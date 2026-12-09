import { useState } from "react";
import { CommentAuth } from "~/components/CommentAuth";
import { Footer } from "~/components/Footer";
import { Masthead } from "~/components/Masthead";
import { buildHandle } from "~/lib/auth";
import { authClient } from "~/lib/auth-client";

type Role = "" | "student" | "professional";

type AccountUser = {
  firstName: string;
  role?: string | null;
  company?: string | null;
  wantsNewPosts?: boolean | null;
  handle: string;
};

export default function Account() {
  const { data: session, isPending } = authClient.useSession();

  return (
    <div className="page">
      <Masthead home={false} />
      <main id="top">
        <article className="post">
          <h1 className="post__title">Account</h1>
          {isPending ? null : session?.user ? (
            <EditProfile key={session.user.id} user={session.user} />
          ) : (
            <section aria-labelledby="account-signin-h">
              <h2 id="account-signin-h" className="label">
                Sign in to manage your account
              </h2>
              <CommentAuth />
            </section>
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
function EditProfile({ user }: { user: AccountUser }) {
  const [firstName, setFirstName] = useState(user.firstName);
  const [role, setRole] = useState<Role>((user.role as Role) || "professional");
  const [company, setCompany] = useState(user.company ?? "");
  const [wantsNewPosts, setWantsNewPosts] = useState(user.wantsNewPosts ?? false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = !user.handle.includes(".");
  const previewHandle = isAdmin ? "kartikay" : buildHandle(firstName, company);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const { error: err } = await authClient.updateUser(
        isAdmin ? { firstName } : { firstName, role, company, wantsNewPosts },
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
          type="text"
          autoComplete="given-name"
          value={firstName}
          onChange={(e) => {
            setFirstName(e.target.value);
            setSaved(false);
          }}
        />
      </div>

      {!isAdmin && (
        <>
          <div className="auth__field">
            <label htmlFor="acc-role">I’m a</label>
            <select
              id="acc-role"
              value={role}
              onChange={(e) => {
                setRole(e.target.value as Role);
                setSaved(false);
              }}
            >
              <option value="student">Student</option>
              <option value="professional">Working professional</option>
            </select>
          </div>

          <div className="auth__field">
            <label htmlFor="acc-company">{role === "student" ? "College" : "Company"}</label>
            <input
              id="acc-company"
              type="text"
              value={company}
              onChange={(e) => {
                setCompany(e.target.value);
                setSaved(false);
              }}
            />
          </div>
        </>
      )}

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
        {error}
      </p>

      <div className="auth__actions">
        <button className="btn btn--primary" type="submit" disabled={saving}>
          {saving ? "Saving…" : saved ? "Saved" : "Save"}
        </button>
        <button type="button" className="ilink-btn" onClick={signOut}>
          Sign out
        </button>
      </div>
    </form>
  );
}
