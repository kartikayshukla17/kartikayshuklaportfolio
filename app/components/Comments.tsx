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
  handle: string | null;
};

/**
 * The static HTML has no comments (the page is prerendered), so this starts empty and fetches
 * after the page appears, same as LikeButton. Posting is gated on a session — signed-out
 * visitors see the sign-up/sign-in form (CommentAuth) in the box's place instead. Kartikay
 * (the only admin) additionally sees Reply and Delete on every comment — the server re-checks
 * ADMIN_EMAIL on every such request, so these buttons are a convenience, not the real gate.
 */
export function Comments({ slug }: { slug: string }) {
  const { data: session } = authClient.useSession();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [replyPosting, setReplyPosting] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function load() {
    fetch(`/api/posts/${slug}/comments`)
      .then((res) => res.json())
      .then((data) => setComments(data.comments))
      .catch(() => {});
  }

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

  async function postReply(parentId: string) {
    const validationError = validateCommentText(replyDraft);
    if (validationError) {
      setReplyError(validationError === "empty" ? "Write something first." : "Keep it under 2,000 characters.");
      return;
    }
    setReplyPosting(true);
    setReplyError(null);
    try {
      const res = await fetch(`/api/posts/${slug}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: replyDraft, parentId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReplyError("Couldn’t post that. Try again.");
        return;
      }
      setComments((prev) => [...(prev ?? []), data.comment]);
      setReplyDraft("");
      setReplyingTo(null);
    } catch {
      setReplyError("Couldn’t reach the server. Check your connection and try again.");
    } finally {
      setReplyPosting(false);
    }
  }

  async function deleteComment(id: string) {
    setDeletingId(id);
    try {
      await fetch(`/api/comments/${id}`, { method: "DELETE" });
      load();
    } catch {
      // The comment stays as-is; the admin can try again.
    } finally {
      setDeletingId(null);
    }
  }

  const isAdmin = !!session?.user && !session.user.handle.includes(".");
  const now = new Date();
  const topLevel = comments?.filter((c) => c.parentId === null) ?? [];
  const repliesByParent = new Map<string, Comment[]>();
  for (const c of comments ?? []) {
    if (!c.parentId) continue;
    repliesByParent.set(c.parentId, [...(repliesByParent.get(c.parentId) ?? []), c]);
  }

  function renderComment(c: Comment, isReply: boolean) {
    const isAuthor = c.handle !== null && !c.handle.includes(".");
    return (
      <li key={c.id} className={isReply ? "comment comment--reply" : "comment"}>
        {c.deleted ? (
          <p className="comment__deleted">Comment deleted</p>
        ) : (
          <>
            <p className="comment__meta">
              <span className="comment__handle">{c.handle}</span>
              {isAuthor && <span className="comment__author-badge">AUTHOR</span>} ·{" "}
              {relativeTime(new Date(c.createdAt), now)}
            </p>
            {/* Safe: linkifyAndEscape escapes every character of c.text before adding any markup. */}
            <p className="comment__text" dangerouslySetInnerHTML={{ __html: linkifyAndEscape(c.text) }} />
            {isAdmin && (
              <p className="comment__admin-actions">
                {!isReply && (
                  <button
                    type="button"
                    className="ilink-btn"
                    onClick={() => {
                      setReplyingTo(replyingTo === c.id ? null : c.id);
                      setReplyDraft("");
                      setReplyError(null);
                    }}
                  >
                    Reply
                  </button>
                )}
                <button
                  type="button"
                  className="ilink-btn"
                  disabled={deletingId === c.id}
                  onClick={() => deleteComment(c.id)}
                >
                  {deletingId === c.id ? "Deleting…" : "Delete"}
                </button>
              </p>
            )}
            {isAdmin && replyingTo === c.id && (
              <div className="comment-box comment-box--reply">
                <label htmlFor={`reply-${c.id}`} className="sr-only">
                  Write a reply
                </label>
                <textarea
                  id={`reply-${c.id}`}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder="Write a reply…"
                  maxLength={MAX_COMMENT_LENGTH}
                  aria-invalid={replyError ? true : undefined}
                />
                <div className="comment-box__row">
                  <span className="comment-box__count" aria-hidden="true">
                    {replyDraft.length}/{MAX_COMMENT_LENGTH}
                  </span>
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={replyPosting}
                    onClick={() => postReply(c.id)}
                  >
                    {replyPosting ? "Posting…" : "Reply"}
                  </button>
                </div>
                <p className="auth__error" role="alert">
                  {replyError}
                </p>
              </div>
            )}
          </>
        )}
        {!isReply && repliesByParent.has(c.id) && (
          <ul className="comments comments--replies">
            {repliesByParent.get(c.id)!.map((reply) => renderComment(reply, true))}
          </ul>
        )}
      </li>
    );
  }

  return (
    <section aria-labelledby="comments-h">
      <h2 id="comments-h" className="label">
        Comments{comments ? ` · ${comments.length}` : ""}
      </h2>

      {topLevel.length > 0 && <ul className="comments">{topLevel.map((c) => renderComment(c, false))}</ul>}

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
