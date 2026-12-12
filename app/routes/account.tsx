import { useEffect, useState } from "react";
import { Avatar } from "~/components/Avatar";
import { BackLink } from "~/components/BackLink";
import { AvatarPicker } from "~/components/AvatarPicker";
import { Footer } from "~/components/Footer";
import { Masthead } from "~/components/Masthead";
import { Input } from "~/components/Input";
import { OtpInput } from "~/components/OtpInput";
import { PrimaryButton } from "~/components/PrimaryButton";
import { SelectField } from "~/components/SelectField";
import { SignInFlow } from "~/components/SignInFlow";
import { ThinkingLine } from "~/components/ThinkingLine";
import { buildHandle, missingProfileFields } from "~/lib/auth";
import { parseAvatarSettings, serializeAvatarSettings } from "~/lib/avatar";
import { authClient } from "~/lib/auth-client";
import { describeErrors } from "~/lib/contact";
import { focusOnMount } from "~/lib/focusOnMount";
import { HttpError } from "~/lib/observability/failure";
import { reportFailure, setSentryUser } from "~/lib/sentry.client";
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

const ACCOUNT_LOADING = ["Loading your account…", "Still loading your account…"];

export default function Account() {
  const { data: session, isPending, refetch } = authClient.useSession();
  // Error reports carry the signed-in reader's internal id, nothing else about them.
  const userId = session?.user?.id ?? null;
  useEffect(() => setSentryUser(userId), [userId]);
  const [accountDeleted, setAccountDeleted] = useState(false);

  return (
    <div className="page">
      <Masthead home={false} />
      <main id="top">
        <article className="post">
          <BackLink fallback={{ href: "/blog", label: "All posts" }} />
          <h1 className="post__title">Account</h1>
          <div className="account" aria-busy={(isPending && !accountDeleted) || undefined}>
            {accountDeleted ? (
              <p className="auth__status" tabIndex={-1} ref={focusOnMount}>
                Your account has been deleted. Thanks for reading.
              </p>
            ) : isPending ? (
              <p className="auth__status">
                <ThinkingLine states={ACCOUNT_LOADING} />
              </p>
            ) : nextStep(session) === "done" && session?.user ? (
              <>
                <section aria-labelledby="account-profile-h">
                  <h2 id="account-profile-h" className="label">
                    Profile
                  </h2>
                  <EditProfile key={session.user.id} user={session.user} onPhotoChange={() => refetch()} />
                </section>
                {/* Same admin rule as EditProfile; the pages behind this link check ADMIN_EMAIL on the server. */}
                {!(session.user as AccountUser).handle.includes(".") && (
                  <section aria-labelledby="account-posts-h">
                    <h2 id="account-posts-h" className="label label--sub">
                      Writing
                    </h2>
                    <p>
                      <a className="ilink" href="/admin/posts">
                        Your posts
                      </a>
                    </p>
                  </section>
                )}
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
          </div>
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
        reportFailure("account", err);
        setError("Couldn’t save that. Try again.");
        return;
      }
      setSaved(true);
    } catch (err) {
      reportFailure("account", err);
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
      <Input
        className="auth__field"
        label="First name"
        id="acc-first-name"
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

          <Input
            className="auth__field"
            label={role === "student" ? "College" : "Company"}
            id="acc-company"
            type="text"
            value={company}
            onChange={(e) => {
              setCompany(e.target.value);
              setSaved(false);
            }}
            aria-invalid={isMissing("company")}
            aria-describedby="account-error"
          />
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

      {/* The sign-in dialog's preview: how comments will show this reader once saved. */}
      <div className="byline auth__preview" role="group" aria-label="How you appear on comments">
        <Avatar handle={previewHandle} avatar={serializeAvatarSettings(avatar)} image={image} size={32} />
        <div>
          <p className="byline__name">
            {firstName.trim() || "Your name"}
            {!isAdmin && company.trim() && <span className="post__meta"> · {company.trim()}</span>}
          </p>
          <p className="post__meta">{previewHandle}</p>
        </div>
      </div>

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
      {/* The button's "Saved" isn't announced on its own: a label change on a focused button is silent. */}
      <p className="sr-only" role="status">
        {saved ? "Profile saved" : ""}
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
  const [failedTries, setFailedTries] = useState(0);

  async function sendCode() {
    setSending(true);
    setError(null);
    try {
      const { error: err } = await authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" });
      if (err) {
        reportFailure("account", err);
        setError("Couldn’t send a code. Try again.");
        return;
      }
      setStage("code");
    } catch (err) {
      reportFailure("account", err);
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
        // A wrong code is a 4xx and isn't reported; a 5xx here is ours.
        reportFailure("account", new HttpError(res.status, "delete account"));
        setError("That code’s wrong or expired. Request a new one.");
        setFailedTries((n) => n + 1);
        return;
      }
      await authClient.signOut();
      onDeleted();
    } catch (err) {
      reportFailure("account", err);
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
      <p className="danger-zone__text">Removes your account, your sessions, and your comments.</p>

      {stage === "idle" ? (
        <button
          type="button"
          className="btn btn--secondary btn--sm danger-zone__btn"
          onClick={sendCode}
          disabled={sending}
          aria-busy={sending || undefined}
        >
          {sending ? "Sending…" : "Delete account"}
        </button>
      ) : (
        <div className="auth__field">
          <label htmlFor="delete-otp">6-digit code</label>
          {/* No onComplete: deleting stays a deliberate press of Confirm delete, never a side effect of typing. */}
          <OtpInput
            id="delete-otp"
            // Mounts in place of the button just pressed, which would otherwise drop focus to the page.
            autoFocus
            value={otp}
            onValueChange={(next) => {
              setOtp(next);
              if (error) setError(null);
            }}
            readOnly={deleting}
            shake={failedTries}
            aria-invalid={error ? true : undefined}
            aria-describedby="delete-otp-hint delete-error"
          />
          <p id="delete-otp-hint" className="auth__hint">
            Sent to <bdi>{email}</bdi>
          </p>
          <div className="auth__actions">
            <PrimaryButton disabled={deleting || otp.length !== 6} busy={deleting} onClick={confirmDelete}>
              {deleting ? "Deleting…" : "Confirm delete"}
            </PrimaryButton>
          </div>
        </div>
      )}

      <p id="delete-error" className="auth__error" role="alert">
        {error}
      </p>
    </section>
  );
}
