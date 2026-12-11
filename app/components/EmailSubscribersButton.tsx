import { useState } from "react";
import { authClient } from "~/lib/auth-client";
import { HttpError } from "~/lib/observability/failure";
import { reportFailure } from "~/lib/sentry.client";

/** Admin-only (Kartikay — whoever's handle has no dot). The server re-checks ADMIN_EMAIL on
 * every request regardless, so this visibility check is a convenience, not the real gate. */
export function EmailSubscribersButton({ slug }: { slug: string }) {
  const { data: session } = authClient.useSession();
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ sentNow: number; totalSent: number; remaining: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!session?.user || session.user.handle.includes(".")) return null;

  async function send() {
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/posts/${slug}/email-subscribers`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        reportFailure("email-subscribers", new HttpError(res.status, "email subscribers"));
        setError("Couldn’t send that. Try again.");
        return;
      }
      setResult(data);
    } catch (err) {
      reportFailure("email-subscribers", err);
      setError("Couldn’t reach the server. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <p className="comment__admin-actions">
      <button type="button" className="ilink-btn" onClick={send} disabled={sending} aria-busy={sending || undefined}>
        {sending ? "Sending…" : "Email subscribers about this post"}
      </button>
      {/* Always rendered, so the result is read out when it arrives. */}
      <span role="status">
        {result && (
          <span className="comment-box__count">
            {result.sentNow} sent just now · {result.totalSent} sent in total
            {result.remaining > 0 ? ` · ${result.remaining} left for a later day` : ""}
          </span>
        )}
        {error && <span className="comment-box__count comment-box__count--error">{error}</span>}
      </span>
    </p>
  );
}
