import { useEffect, useId, useRef, useState } from "react";
import { authClient } from "~/lib/auth-client";
import { buildHandle, companyFromEmailDomain, isValidEmail } from "~/lib/auth";
import { type AvatarSettings, parseAvatarSettings, serializeAvatarSettings } from "~/lib/avatar";
import { describeErrors } from "~/lib/contact";
import { NETWORK_FAILED, nextStep, type Step } from "~/lib/signInFlow";
import { AvatarPicker } from "./AvatarPicker";
import { PrimaryButton } from "./PrimaryButton";
import { SelectField } from "./SelectField";

type Role = "" | "student" | "professional";
type ProfileField = "firstName" | "role" | "company" | "isAdult";
type Missing<F> = { field: F; need: string }[];

const RESEND_SECONDS = 30;

/** What the sign-in response and the session both carry about the user, as far as this flow cares. */
type FlowUser = {
  email?: string;
  handle?: string | null;
  firstName?: string | null;
  role?: string | null;
  company?: string | null;
  profileComplete?: boolean | null;
  avatar?: string | null;
};

/**
 * Email-first sign-in (Better Auth email-OTP): email → 6-digit code → a profile, only when the
 * account is new. The code is sent whether or not an account exists, and only the inbox owner
 * learns which it was. A returning reader is done after the code.
 *
 * `mode="dialog"` sits in SignInDialog and ends with Post comment (the parent posts the draft in
 * `onDone`); `mode="inline"` sits on /account and ends with Save. `startAt` overrides where it
 * starts; by default that's nextStep(session).
 *
 * Buttons stay enabled and each step is checked on submit, so it can say what's still missing.
 * The first field of each step carries data-autofocus; SignInDialog focuses it on open, and the
 * flow moves focus to it on every step change.
 */
export function SignInFlow({
  onDone,
  mode,
  startAt,
}: {
  onDone(): void | Promise<void>;
  mode: "dialog" | "inline";
  startAt?: Step;
}) {
  const { data: session } = authClient.useSession();
  const sessionUser = session?.user as FlowUser | undefined;
  const uid = useId();
  const fieldId = (name: string) => `${uid}-${name}`;
  const errorId = fieldId("error");
  const formRef = useRef<HTMLFormElement>(null);

  const [step, setStep] = useState<Step>(() => {
    // The profile step needs someone signed in to save to.
    if (startAt && (startAt !== "profile" || session?.user)) return startAt;
    const s = nextStep(session);
    return s === "done" ? "email" : s;
  });
  // The user from the sign-in response, until the session refetch catches up.
  const [verifiedUser, setVerifiedUser] = useState<FlowUser | null>(null);
  const user = sessionUser ?? verifiedUser ?? undefined;

  // Email step
  const [email, setEmail] = useState("");
  const [honeypot, setHoneypot] = useState(false);
  const [emailAttempted, setEmailAttempted] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<"invalid" | "network" | null>(null);

  // Code step
  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<"short" | "expired" | "wrong" | "too-many" | "network" | null>(
    null,
  );
  const [resendIn, setResendIn] = useState(0);

  // Profile step (pre-filled from the session when there is one: a blanked profile keeps its values)
  const [firstName, setFirstName] = useState(sessionUser?.firstName ?? "");
  const [role, setRole] = useState<Role>(() => {
    const r = sessionUser?.role;
    return r === "student" || r === "professional" ? r : "";
  });
  const [company, setCompany] = useState(
    () => sessionUser?.company || (companyFromEmailDomain(sessionUser?.email ?? "") ?? ""),
  );
  const [companyTouched, setCompanyTouched] = useState(false);
  const [isAdult, setIsAdult] = useState(false);
  const [wantsNewPosts, setWantsNewPosts] = useState(false);
  // Null until the picker is touched: the user (and so the default seed) can arrive after mount.
  const [avatarChoice, setAvatarChoice] = useState<AvatarSettings | null>(null);
  const [profileAttempted, setProfileAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<"failed" | "network" | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setInterval(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [resendIn]);

  // Set once the step has changed: later steps fade in, the first one the reader sees doesn't.
  const [prevStep, setPrevStep] = useState(step);
  const [stepped, setStepped] = useState(false);
  if (step !== prevStep) {
    setPrevStep(step);
    setStepped(true);
  }
  // Each step is its own <form> (key), so the entrance runs on every change.
  const formProps = { ref: formRef, className: "auth", noValidate: true, "data-stepped": stepped || undefined };

  // On a step change (not on first render: the account page shouldn't grab focus on load).
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    formRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [step]);

  const trimmedEmail = email.trim();
  const accountEmail = user?.email ?? trimmedEmail;
  // On the client, the admin is the handle without a dot (reader handles, placeholders included, have one).
  const isAdmin = !!user?.handle && !user.handle.includes(".");

  /* ---------- Email ---------- */

  const emailMissing: Missing<"email"> = [];
  if (!trimmedEmail) emailMissing.push({ field: "email", need: "your email" });
  else if (!isValidEmail(trimmedEmail))
    emailMissing.push({ field: "email", need: "an email address with an @ and a domain" });
  const showEmailMissing = emailAttempted && emailMissing.length > 0;

  async function requestCode() {
    setSending(true);
    setSendError(null);
    try {
      const { error } = await authClient.emailOtp.sendVerificationOtp({ email: trimmedEmail, type: "sign-in" });
      if (error) {
        setSendError("invalid");
        return false;
      }
      setResendIn(RESEND_SECONDS);
      return true;
    } catch {
      setSendError("network");
      return false;
    } finally {
      setSending(false);
    }
  }

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    if (honeypot) {
      // Bots fill every field, including this hidden one. Pretend it worked; nothing is sent.
      setStep("code");
      setResendIn(RESEND_SECONDS);
      return;
    }
    if (sending) return;
    setEmailAttempted(true);
    if (emailMissing.length > 0) {
      document.getElementById(fieldId("email"))?.focus();
      return;
    }
    if (await requestCode()) setStep("code");
  }

  /* ---------- Code ---------- */

  async function resend() {
    if (resendIn > 0 || sending) return;
    await requestCode();
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (verifying) return;
    if (otp.length !== 6) {
      setVerifyError("short");
      document.getElementById(fieldId("otp"))?.focus();
      return;
    }
    setVerifying(true);
    setVerifyError(null);
    try {
      const { data, error } = await authClient.signIn.emailOtp({ email: trimmedEmail, otp });
      if (error) {
        if (error.message === "OTP expired") setVerifyError("expired");
        else if (error.message === "Too many attempts") setVerifyError("too-many");
        else setVerifyError("wrong");
        return;
      }
      setOtp("");
      let signedIn = (data?.user ?? null) as FlowUser | null;
      if (typeof signedIn?.profileComplete !== "boolean") {
        // Not in the response for some reason: ask for the session rather than guess.
        const fresh = await authClient.getSession();
        signedIn = (fresh.data?.user ?? null) as FlowUser | null;
      }
      setVerifiedUser(signedIn);
      if (nextStep({ user: signedIn }) === "done") {
        await onDone();
        return;
      }
      if (!companyTouched && !company && role !== "student") setCompany(companyFromEmailDomain(trimmedEmail) ?? "");
      setStep("profile");
    } catch {
      setVerifyError("network");
    } finally {
      setVerifying(false);
    }
  }

  function changeEmail() {
    setStep("email");
    setOtp("");
    setVerifyError(null);
  }

  /* ---------- Profile ---------- */

  function handleRoleChange(value: Role) {
    setRole(value);
    if (!companyTouched) setCompany(value === "student" ? "" : (companyFromEmailDomain(accountEmail) ?? ""));
  }

  // In form order, so the first one is where focus goes.
  const profileMissing: Missing<ProfileField> = [];
  if (!firstName.trim()) profileMissing.push({ field: "firstName", need: "your first name" });
  if (!isAdmin) {
    if (!role) profileMissing.push({ field: "role", need: "whether you’re a student or working" });
    if (!company.trim())
      profileMissing.push({ field: "company", need: role === "student" ? "your college" : "your company" });
    if (!isAdult) profileMissing.push({ field: "isAdult", need: "a tick to confirm you’re 18 or older" });
  }
  const showProfileMissing = profileAttempted && profileMissing.length > 0;
  const isMissing = (field: ProfileField) =>
    (showProfileMissing && profileMissing.some((m) => m.field === field)) || undefined;

  // Saved with every profile save, touched or not: the default seed is the placeholder handle, and
  // the real handle that replaces it would otherwise swap the face the reader saw here.
  const avatar = avatarChoice ?? parseAvatarSettings(user?.avatar, user?.handle ?? "");

  const handleBase = buildHandle(firstName, company);
  const previewHandle = isAdmin ? user!.handle! : /^[a-z0-9]+\.[a-z0-9]+$/.test(handleBase) ? handleBase : null;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setProfileAttempted(true);
    if (profileMissing.length > 0) {
      document.getElementById(fieldId(profileMissing[0].field))?.focus();
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const avatarJson = serializeAvatarSettings(avatar);
      const { error } = await authClient.updateUser(
        isAdmin
          ? { firstName: firstName.trim(), avatar: avatarJson }
          : { firstName: firstName.trim(), role, company: company.trim(), isAdult, wantsNewPosts, avatar: avatarJson },
      );
      if (error) {
        setSaveError("failed");
        return;
      }
      await onDone();
    } catch {
      setSaveError("network");
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    await authClient.signOut();
  }

  const privacy = (
    <p className="auth__privacy">
      <a className="ilink" href="/privacy">
        Privacy
      </a>
    </p>
  );

  if (step === "code") {
    return (
      <form key={step} {...formProps} onSubmit={verifyCode}>
        <div className="auth__field">
          <label htmlFor={fieldId("otp")}>6-digit code</label>
          <div className="auth__otp-row">
            <input
              id={fieldId("otp")}
              data-autofocus
              className="field auth__otp"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                if (verifyError === "short") setVerifyError(null);
              }}
              aria-invalid={verifyError ? true : undefined}
              aria-describedby={`${fieldId("otp-hint")} ${errorId}`}
            />
            <button
              type="button"
              className="ilink-btn"
              onClick={resend}
              disabled={resendIn > 0 || sending}
              aria-busy={sending || undefined}
            >
              {resendIn > 0 ? `Resend in ${resendIn}s` : sending ? "Resending…" : "Resend"}
            </button>
          </div>
          <p id={fieldId("otp-hint")} className="auth__hint">
            Sent to <bdi>{trimmedEmail}</bdi>
          </p>
        </div>
        <p id={errorId} className="auth__error" role="alert">
          {verifyError === "short" && "Enter the 6-digit code from the email."}
          {verifyError === "expired" && "That code expired. Request a new one."}
          {verifyError === "wrong" && "That code’s wrong. Check it and try again."}
          {verifyError === "too-many" && "Too many wrong tries. Request a new code."}
          {verifyError === "network" && NETWORK_FAILED}
        </p>
        <div className="auth__actions">
          <PrimaryButton type="submit" disabled={verifying} busy={verifying}>
            {verifying ? "Checking…" : "Verify"}
          </PrimaryButton>
          <button type="button" className="ilink-btn" onClick={changeEmail}>
            Use a different email
          </button>
        </div>
        {privacy}
      </form>
    );
  }

  if (step === "profile") {
    return (
      <form key={step} {...formProps} onSubmit={saveProfile}>
        <div className="auth__grid">
          <div className="auth__field">
            <label htmlFor={fieldId("firstName")}>First name</label>
            <input
              id={fieldId("firstName")}
              data-autofocus
              className="field"
              type="text"
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Priya"
              aria-invalid={isMissing("firstName")}
              aria-describedby={errorId}
            />
          </div>

          {!isAdmin && (
            <>
              <div className="auth__field">
                <label htmlFor={fieldId("role")}>I’m a</label>
                <SelectField
                  id={fieldId("role")}
                  value={role}
                  onChange={(e) => handleRoleChange(e.target.value as Role)}
                  aria-invalid={isMissing("role")}
                  aria-describedby={errorId}
                >
                  <option value="" disabled>
                    Choose one
                  </option>
                  <option value="student">Student</option>
                  <option value="professional">Working professional</option>
                </SelectField>
              </div>

              <div className="auth__field">
                <label htmlFor={fieldId("company")}>{role === "student" ? "College" : "Company"}</label>
                <input
                  id={fieldId("company")}
                  className="field"
                  type="text"
                  value={company}
                  onChange={(e) => {
                    setCompanyTouched(true);
                    setCompany(e.target.value);
                  }}
                  placeholder={role === "student" ? "IIT Delhi" : "Stripe"}
                  aria-invalid={isMissing("company")}
                  aria-describedby={errorId}
                />
              </div>
            </>
          )}
        </div>

        <AvatarPicker handle={user?.handle ?? ""} value={avatar} onChange={setAvatarChoice} />

        {previewHandle && (
          <p className="auth__line auth__handle">
            You’ll show as <strong>{previewHandle}</strong>
          </p>
        )}

        {!isAdmin && (
          <>
            <label className="auth__check">
              <input
                id={fieldId("isAdult")}
                type="checkbox"
                checked={isAdult}
                onChange={(e) => setIsAdult(e.target.checked)}
                aria-invalid={isMissing("isAdult")}
                aria-describedby={errorId}
              />
              I’m 18 or older
            </label>
            <label className="auth__check">
              <input type="checkbox" checked={wantsNewPosts} onChange={(e) => setWantsNewPosts(e.target.checked)} />
              Email me when there’s a new post
            </label>
          </>
        )}

        <p id={errorId} className="auth__error" role="alert">
          {showProfileMissing && describeErrors(profileMissing)}
          {!showProfileMissing && saveError === "failed" && "Couldn’t save that. Try again."}
          {!showProfileMissing && saveError === "network" && NETWORK_FAILED}
        </p>

        <div className="auth__actions">
          <PrimaryButton type="submit" disabled={saving} busy={saving}>
            {mode === "dialog" ? (saving ? "Posting…" : "Post comment") : saving ? "Saving…" : "Save"}
          </PrimaryButton>
          {mode === "inline" && (
            <button type="button" className="ilink-btn" onClick={signOut}>
              Sign out
            </button>
          )}
        </div>
        {privacy}
      </form>
    );
  }

  return (
    <form key={step} {...formProps} onSubmit={sendCode}>
      <div className="auth__field">
        <label htmlFor={fieldId("email")}>Email</label>
        <input
          id={fieldId("email")}
          data-autofocus
          className="field"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          aria-invalid={showEmailMissing || undefined}
          aria-describedby={`${fieldId("email-hint")} ${errorId}`}
        />
        <p id={fieldId("email-hint")} className="auth__hint">
          No password. We email you a 6-digit code.
        </p>
      </div>

      {/* Honeypot: people never see or reach it */}
      <input
        className="botcheck"
        type="checkbox"
        name="botcheck"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        checked={honeypot}
        onChange={(e) => setHoneypot(e.target.checked)}
      />

      <p id={errorId} className="auth__error" role="alert">
        {showEmailMissing && describeErrors(emailMissing)}
        {!showEmailMissing && sendError === "invalid" && "Couldn’t send a code to that address. Check it and try again."}
        {!showEmailMissing && sendError === "network" && NETWORK_FAILED}
      </p>

      <div className="auth__actions">
        <PrimaryButton type="submit" disabled={sending} busy={sending}>
          {sending ? "Sending…" : "Send code"}
        </PrimaryButton>
      </div>
      {privacy}
    </form>
  );
}
