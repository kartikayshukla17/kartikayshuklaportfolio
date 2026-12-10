import { useState } from "react";
import { AvatarPicker } from "~/components/AvatarPicker";
import { Footer } from "~/components/Footer";
import { Masthead } from "~/components/Masthead";
import { PrimaryButton } from "~/components/PrimaryButton";
import { SelectField } from "~/components/SelectField";
import { SignInFlow } from "~/components/SignInFlow";
import { buildHandle, missingProfileFields } from "~/lib/auth";
import { parseAvatarSettings, serializeAvatarSettings } from "~/lib/avatar";
import { authClient } from "~/lib/auth-client";
import { describeErrors } from "~/lib/contact";
import { nextStep } from "~/lib/signInFlow";

type Role = "" | "student" | "professional";

type AccountUser = {
  id: string;
  email: string;
  firstName?: string | null;
  role?: string | null;
  company?: string | null;
  wantsNewPosts?: boolean | null;
  handle: string;
  avatar?: string | null;
  image?: string | null;
};

export default function Account() {
  const { data: session, isPending, refetch } = authClient.useSession();
  const [accountDeleted, setAccountDeleted] = useState(false);

  return (
    <div className="page">
      <Masthead home={false} />
      <main id="top">
        <article className="post">
          <h1 className="post__title">Account</h1>
          {accountDeleted ? (
            <p className="auth__status">Your account has been deleted. Thanks for reading.</p>
          ) : isPending ? null : nextStep(session) === "done" && session?.user ? (
            <>
              <EditProfile key={session.user.id} user={session.user} onPhotoChange={() => refetch()} />
              <DeleteAccount email={session.user.email} onDeleted={() => setAccountDeleted(true)} />
              <p className="auth__privacy">
                <a className="ilink" href="/privacy">
                  Privacy
                </a>
              </p>
            </>
          ) : (
            // Signed out, or signed in with an unfinished profile. Keyed by user, so a sign-in or a
            // sign-out remounts the flow at nextStep(session): signing out from the profile step
            // goes back to the email step. The company guess comes from the session's email.
            <>
              <section aria-labelledby="account-signin-h">
                <h2 id="account-signin-h" className="label">
                  {session?.user ? "Finish your profile" : "Sign in to manage your account"}
                </h2>
                <SignInFlow key={session?.user?.id ?? "signed-out"} mode="inline" onDone={() => {}} />
              </section>
              {session?.user && (
                <DeleteAccount email={session.user.email} onDeleted={() => setAccountDeleted(true)} />
              )}
            </>
          )}
        </article>
      </main>
      <Footer />
    </div>
  );
}

/**
 * Comments only store a userId and join the handle live, so saving a new firstName/company here
 * (which the server's databaseHooks.user.update.before rebuilds into a handle) is all it takes
 * for every past comment to show the new handle too.
 */
function EditProfile({ user, onPhotoChange }: { user: AccountUser; onPhotoChange: () => void }) {
  const [firstName, setFirstName] = useState(user.firstName ?? "");
  const [role, setRole] = useState<Role>((user.role as Role) || "professional");
  const [company, setCompany] = useState(user.company ?? "");
  const [wantsNewPosts, setWantsNewPosts] = useState(user.wantsNewPosts ?? false);
  const [avatar, setAvatar] = useState(() => parseAvatarSettings(user.avatar, user.handle));
  // Saved by the photo route the moment it changes, not by Save; shown here straight away while
  // the session refetches (which is what updates the avatar everywhere else).
  const [image, setImage] = useState(user.image ?? null);
  // A photo upload or removal in flight: Save waits, so it can't race the photo route.
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = !user.handle.includes(".");
  const previewHandle = isAdmin ? "kartikay" : buildHandle(firstName, company);

  // The same rule as the sign-in profile step; 18+ was confirmed there and isn't asked again.
  const missing = missingProfileFields({ firstName, role, company, isAdult: true }, { isAdmin });
  const showMissing = attempted && missing.length > 0;
  const isMissing = (field: string) => (showMissing && missing.some((m) => m.field === field)) || undefined;
  const fieldIds: Record<string, string> = { firstName: "acc-first-name", role: "acc-role", company: "acc-company" };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving || photoBusy) return;
    setAttempted(true);
    if (missing.length > 0) {
      // Blanking a required field would quietly un-finish the profile, so it isn't sent.
      setSaved(false);
      document.getElementById(fieldIds[missing[0].field])?.focus();
      return;
    }
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      // The avatar goes with every save: with no saved avatar the seed is the handle, which a
      // company edit here would change, swapping the face the reader is looking at.
      const avatarJson = serializeAvatarSettings(avatar);
      const { error: err } = await authClient.updateUser(
        isAdmin
          ? { firstName: firstName.trim(), avatar: avatarJson }
          : { firstName: firstName.trim(), role, company: company.trim(), wantsNewPosts, avatar: avatarJson },
      );
      if (err) {
        setError("Couldn’t save that. Try again.");
        return;
      }
      setSaved(true);
    } catch {
      setError("Couldn’t reach the server. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    await authClient.signOut();
  }

  return (
    <form className="auth" onSubmit={save} noValidate>
      <div className="auth__field">
        <label htmlFor="acc-first-name">First name</label>
        <input
          id="acc-first-name"
          className="field"
          type="text"
          autoComplete="given-name"
          value={firstName}
          onChange={(e) => {
            setFirstName(e.target.value);
            setSaved(false);
          }}
          aria-invalid={isMissing("firstName")}
          aria-describedby="account-error"
        />
      </div>

      {!isAdmin && (
        <>
          <div className="auth__field">
            <label htmlFor="acc-role">I’m a</label>
            <SelectField
              id="acc-role"
              value={role}
              onChange={(e) => {
                setRole(e.target.value as Role);
                setSaved(false);
              }}
              aria-invalid={isMissing("role")}
              aria-describedby="account-error"
            >
              <option value="student">Student</option>
              <option value="professional">Working professional</option>
            </SelectField>
          </div>

          <div className="auth__field">
            <label htmlFor="acc-company">{role === "student" ? "College" : "Company"}</label>
            <input
              id="acc-company"
              className="field"
              type="text"
              value={company}
              onChange={(e) => {
                setCompany(e.target.value);
                setSaved(false);
              }}
              aria-invalid={isMissing("company")}
              aria-describedby="account-error"
            />
          </div>
        </>
      )}

      <AvatarPicker
        handle={user.handle}
        value={avatar}
        onChange={(next) => {
          setAvatar(next);
          setSaved(false);
        }}
        photo={{
          image,
          userId: user.id,
          onChange: (next) => {
            setImage(next);
            onPhotoChange();
          },
          onBusyChange: setPhotoBusy,
        }}
      />

      <p className="auth__line">
        Your handle: <strong>{previewHandle}</strong>
      </p>

      {!isAdmin && (
        <label className="auth__check">
          <input
            type="checkbox"
            checked={wantsNewPosts}
            onChange={(e) => {
              setWantsNewPosts(e.target.checked);
              setSaved(false);
            }}
          />
          Email me when there’s a new post
        </label>
      )}

      <p id="account-error" className="auth__error" role="alert">
        {showMissing ? describeErrors(missing) : error}
      </p>

      <div className="auth__actions">
        <PrimaryButton type="submit" disabled={saving || photoBusy} busy={saving}>
          {saving ? "Saving…" : saved ? "Saved" : "Save"}
        </PrimaryButton>
        <button type="button" className="ilink-btn" onClick={signOut}>
          Sign out
        </button>
      </div>
    </form>
  );
}

/**
 * A fresh 6-digit code on the same channel as signing in, confirming it's really the account
 * holder before anything is removed — not just whoever is holding the long-lived session cookie.
 */
function DeleteAccount({ email, onDeleted }: { email: string; onDeleted: () => void }) {
  const [stage, setStage] = useState<"idle" | "code">("idle");
  const [otp, setOtp] = useState("");
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    setSending(true);
    setError(null);
    try {
      const { error: err } = await authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" });
      if (err) {
        setError("Couldn’t send a code. Try again.");
        return;
      }
      setStage("code");
    } catch {
      setError("Couldn’t reach the server. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  async function confirmDelete() {
    if (otp.length !== 6 || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp }),
      });
      if (!res.ok) {
        setError("That code’s wrong or expired. Request a new one.");
        return;
      }
      await authClient.signOut();
      onDeleted();
    } catch {
      setError("Couldn’t reach the server. Check your connection and try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="danger-zone" aria-labelledby="delete-account-h">
      <h2 id="delete-account-h" className="label label--sub">
        Delete account
      </h2>
      <p className="auth__line">Removes your account, your sessions, and your comments.</p>

      {stage === "idle" ? (
        <button
          type="button"
          className="btn btn--secondary"
          onClick={sendCode}
          disabled={sending}
          aria-busy={sending || undefined}
        >
          {sending ? "Sending…" : "Delete account"}
        </button>
      ) : (
        <div className="auth__otp-row">
          <input
            className="field auth__otp"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            aria-label="6-digit code"
            aria-invalid={error ? true : undefined}
          />
          <PrimaryButton disabled={deleting || otp.length !== 6} busy={deleting} onClick={confirmDelete}>
            {deleting ? "Deleting…" : "Confirm delete"}
          </PrimaryButton>
        </div>
      )}

      <p className="auth__error" role="alert">
        {error}
      </p>
    </section>
  );
}
