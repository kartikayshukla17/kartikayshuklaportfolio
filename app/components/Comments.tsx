import { useEffect, useState } from "react";
import { authClient } from "~/lib/auth-client";
import { MAX_COMMENT_LENGTH, linkifyAndEscape, relativeTime, validateCommentText } from "~/lib/comments";
import { CommentAuth } from "./CommentAuth";

type Comment = {
  id: string;
  text: string;
  parentId: string | null;
  createdAt: string;
  deleted: boolean;
  handle: string;
};

/**
 * The static HTML has no comments (the page is prerendered), so this starts empty and fetches
 * after the page appears, same as LikeButton. Posting is gated on a session — signed-out
 * visitors see the sign-up/sign-in form (CommentAuth) in the box's place instead.
 */
export function Comments({ slug }: { slug: string }) {
  const { data: session } = authClient.useSession();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/posts/${slug}/comments`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setComments(data.comments);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug]);

  async function post(e: React.FormEvent) {
    e.preventDefault();
    const validationError = validateCommentText(draft);
    if (validationError) {
      setError(validationError === "empty" ? "Write something first." : "Keep it under 2,000 characters.");
      return;
    }
    setPosting(true);
    setError(null);
    try {
      const res = await fetch(`/api/posts/${slug}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: draft }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(res.status === 429 ? data.error : "Couldn’t post that. Try again.");
        return;
      }
      setComments((prev) => [...(prev ?? []), data.comment]);
      setDraft("");
    } catch {
      setError("Couldn’t reach the server. Check your connection and try again.");
    } finally {
      setPosting(false);
    }
  }

  const now = new Date();

  return (
    <section aria-labelledby="comments-h">
      <h2 id="comments-h" className="label">
        Comments{comments ? ` · ${comments.length}` : ""}
      </h2>

      {comments && comments.length > 0 && (
        <ul className="comments">
          {comments.map((c) => (
            <li key={c.id} className="comment">
              <p className="comment__meta">
                <span className="comment__handle">{c.handle}</span> · {relativeTime(new Date(c.createdAt), now)}
              </p>
              {/* Safe: linkifyAndEscape escapes every character of c.text before adding any markup. */}
              <p className="comment__text" dangerouslySetInnerHTML={{ __html: linkifyAndEscape(c.text) }} />
            </li>
          ))}
        </ul>
      )}

      {session?.user ? (
        <form className="comment-box" onSubmit={post} noValidate>
          <label htmlFor="comment-text" className="sr-only">
            Write a comment
          </label>
          <textarea
            id="comment-text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write your comment…"
            maxLength={MAX_COMMENT_LENGTH}
            aria-invalid={error ? true : undefined}
            aria-describedby="comment-error"
          />
          <div className="comment-box__row">
            <span className="comment-box__count" aria-hidden="true">
              {draft.length}/{MAX_COMMENT_LENGTH}
            </span>
            <button className="btn btn--primary" type="submit" disabled={posting}>
              {posting ? "Posting…" : "Post"}
            </button>
          </div>
          <p id="comment-error" className="auth__error" role="alert">
            {error}
          </p>
        </form>
      ) : (
        <CommentAuth />
      )}
    </section>
  );
}
