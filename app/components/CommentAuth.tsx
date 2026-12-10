import { useEffect, useRef, useState } from "react";
import { authClient } from "~/lib/auth-client";
import { companyFromEmailDomain, isValidEmail } from "~/lib/auth";
import { describeErrors } from "~/lib/contact";
import { PrimaryButton } from "./PrimaryButton";
import { SelectField } from "./SelectField";

type Role = "" | "student" | "professional";
type Profile = { email: string; firstName: string; role: Role; company: string; wantsNewPosts: boolean };
type Field = "email" | "firstName" | "role" | "company" | "isAdult";

const CACHE_KEY = "comment-profile";
const RESEND_SECONDS = 30;

const FIELD_IDS: Record<Field, string> = {
  email: "a-email",
  firstName: "a-first-name",
  role: "a-role",
  company: "a-company",
  isAdult: "a-adult",
};

function readCache(): Profile | null {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null");
    return saved && typeof saved.email === "string" ? saved : null;
  } catch {
    return null;
  }
}

function writeCache(profile: Profile) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(profile));
  } catch {
    /* no storage: nothing to remember for next time */
  }
}

/**
 * Sign-up / sign-in for comments (Better Auth email-OTP). A browser that has signed up before
 * skips straight to an email + code form by matching the typed email against a locally cached
 * profile — the server is never asked whether an email is registered, so that fact never leaks.
 *
 * The buttons stay enabled and the form is checked on submit, so it can say what's still missing
 * instead of greying out with no reason. Renders nothing once signed in; the parent shows who is
 * signed in.
 */
export function CommentAuth() {
  const { data: session, isPending } = authClient.useSession();
  const [mounted, setMounted] = useState(false);
  const [cache, setCache] = useState<Profile | null>(null);

  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("");
  const [company, setCompany] = useState("");
  const [companyTouched, setCompanyTouched] = useState(false);
  const [isAdult, setIsAdult] = useState(false);
  const [wantsNewPosts, setWantsNewPosts] = useState(false);
  const [honeypot, setHoneypot] = useState(false);
  const [attempted, setAttempted] = useState(false);

  const [stage, setStage] = useState<"form" | "code">("form");
  const [otp, setOtp] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sendError, setSendError] = useState<"invalid" | "network" | null>(null);
  const [verifyError, setVerifyError] = useState<"short" | "expired" | "wrong" | "too-many" | "network" | null>(
    null,
  );
  const [resendIn, setResendIn] = useState(0);
  const otpRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
    setCache(readCache());
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setInterval(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [resendIn]);

  useEffect(() => {
    if (stage === "code") otpRef.current?.focus();
  }, [stage]);

  const trimmedEmail = email.trim();
  const known = !!cache && cache.email.toLowerCase() === trimmedEmail.toLowerCase();

  function handleEmailChange(value: string) {
    setEmail(value);
    if (!companyTouched && role !== "student") {
      const guess = companyFromEmailDomain(value);
      if (guess) setCompany(guess);
    }
  }

  function handleRoleChange(value: Role) {
    setRole(value);
    if (!companyTouched) setCompany(value === "student" ? "" : (companyFromEmailDomain(email) ?? ""));
  }

  // In form order, so the first one is where focus goes.
  const missing: { field: Field; need: string }[] = [];
  if (!trimmedEmail) missing.push({ field: "email", need: "your email" });
  else if (!isValidEmail(trimmedEmail)) missing.push({ field: "email", need: "an email address with an @ and a domain" });
  if (!known) {
    if (!firstName.trim()) missing.push({ field: "firstName", need: "your first name" });
    if (!role) missing.push({ field: "role", need: "whether you’re a student or working" });
    if (!company.trim())
      missing.push({ field: "company", need: role === "student" ? "your college" : "your company" });
    if (!isAdult) missing.push({ field: "isAdult", need: "a tick to confirm you’re 18 or older" });
  }
  const showMissing = attempted && missing.length > 0;
  const isMissing = (field: Field) => (showMissing && missing.some((m) => m.field === field)) || undefined;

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
      setStage("code");
      setResendIn(RESEND_SECONDS);
      return;
    }
    if (sending) return;
    setAttempted(true);
    if (missing.length > 0) {
      document.getElementById(FIELD_IDS[missing[0].field])?.focus();
      return;
    }
    if (await requestCode()) setStage("code");
  }

  async function resend() {
    if (resendIn > 0 || sending) return;
    await requestCode();
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (verifying) return;
    if (otp.length !== 6) {
      setVerifyError("short");
      otpRef.current?.focus();
      return;
    }
    setVerifying(true);
    setVerifyError(null);
    const profile: Profile = known
      ? cache!
      : { email: trimmedEmail, firstName: firstName.trim(), role, company: company.trim(), wantsNewPosts };
    try {
      const { error } = await authClient.signIn.emailOtp({
        email: trimmedEmail,
        otp,
        firstName: profile.firstName,
        role: profile.role,
        company: profile.company,
        isAdult: known ? true : isAdult,
        wantsNewPosts: profile.wantsNewPosts,
      });
      if (error) {
        if (error.message === "OTP expired") setVerifyError("expired");
        else if (error.message === "Too many attempts") setVerifyError("too-many");
        else setVerifyError("wrong");
        return;
      }
      writeCache(profile);
      setStage("form");
      setOtp("");
    } catch {
      setVerifyError("network");
    } finally {
      setVerifying(false);
    }
  }

  function useDifferentEmail() {
    setStage("form");
    setOtp("");
    setVerifyError(null);
  }

  if (!mounted || isPending || session?.user) return null;

  if (stage === "code") {
    return (
      <form className="auth" onSubmit={verifyCode} noValidate>
        <p className="auth__line">Code sent to {trimmedEmail}</p>
        <div className="auth__otp-row">
          <input
            ref={otpRef}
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
            aria-label="6-digit code"
            aria-invalid={verifyError ? true : undefined}
            aria-describedby="auth-error"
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
        <p id="auth-error" className="auth__error" role="alert">
          {verifyError === "short" && "Enter the 6-digit code from the email."}
          {verifyError === "expired" && "That code expired. Request a new one."}
          {verifyError === "wrong" && "That code's wrong. Check it and try again."}
          {verifyError === "too-many" && "Too many wrong tries. Request a new code."}
          {verifyError === "network" && "Couldn’t reach the server. Check your connection and try again."}
        </p>
        <div className="auth__actions">
          <PrimaryButton type="submit" disabled={verifying} busy={verifying}>
            {verifying ? "Checking…" : "Verify"}
          </PrimaryButton>
          <button type="button" className="ilink-btn" onClick={useDifferentEmail}>
            Use a different email
          </button>
        </div>
        <p className="auth__privacy">
          <a className="ilink" href="/privacy">
            Privacy
          </a>
        </p>
      </form>
    );
  }

  return (
    <form className="auth" onSubmit={sendCode} noValidate>
      <div className="auth__grid">
        <div className="auth__field">
          <label htmlFor="a-email">Email</label>
          <input
            id="a-email"
            className="field"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => handleEmailChange(e.target.value)}
            placeholder="you@company.com"
            aria-invalid={isMissing("email")}
            aria-describedby="auth-error"
          />
        </div>

        {!known && (
          <>
            <div className="auth__field">
              <label htmlFor="a-first-name">First name</label>
              <input
                id="a-first-name"
                className="field"
                type="text"
                autoComplete="given-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Priya"
                aria-invalid={isMissing("firstName")}
                aria-describedby="auth-error"
              />
            </div>

            <div className="auth__field">
              <label htmlFor="a-role">I’m a</label>
              <SelectField
                id="a-role"
                value={role}
                onChange={(e) => handleRoleChange(e.target.value as Role)}
                aria-invalid={isMissing("role")}
                aria-describedby="auth-error"
              >
                <option value="" disabled>
                  Choose one
                </option>
                <option value="student">Student</option>
                <option value="professional">Working professional</option>
              </SelectField>
            </div>

            <div className="auth__field">
              <label htmlFor="a-company">{role === "student" ? "College" : "Company"}</label>
              <input
                id="a-company"
                className="field"
                type="text"
                value={company}
                onChange={(e) => {
                  setCompanyTouched(true);
                  setCompany(e.target.value);
                }}
                placeholder={role === "student" ? "IIT Delhi" : "Stripe"}
                aria-invalid={isMissing("company")}
                aria-describedby="auth-error"
              />
            </div>
          </>
        )}
      </div>

      {!known && (
        <>
          <label className="auth__check">
            <input
              id="a-adult"
              type="checkbox"
              checked={isAdult}
              onChange={(e) => setIsAdult(e.target.checked)}
              aria-invalid={isMissing("isAdult")}
              aria-describedby="auth-error"
            />
            I’m 18 or older
          </label>
          <label className="auth__check">
            <input
              type="checkbox"
              checked={wantsNewPosts}
              onChange={(e) => setWantsNewPosts(e.target.checked)}
            />
            Email me when there’s a new post
          </label>
        </>
      )}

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

      <p id="auth-error" className="auth__error" role="alert">
        {showMissing && describeErrors(missing)}
        {!showMissing && sendError === "invalid" && "Couldn’t send a code to that address. Check it and try again."}
        {!showMissing && sendError === "network" && "Couldn’t reach the server. Check your connection and try again."}
      </p>

      <div className="auth__actions">
        <PrimaryButton type="submit" disabled={sending} busy={sending}>
          {sending ? "Sending…" : "Send code"}
        </PrimaryButton>
      </div>
      <p className="auth__privacy">
        <a className="ilink" href="/privacy">
          Privacy
        </a>
      </p>
    </form>
  );
}
