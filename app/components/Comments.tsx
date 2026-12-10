import { useEffect, useRef, useState } from "react";
import { authClient } from "~/lib/auth-client";
import { clearDraft, readDraft, safeStorage, writeDraft } from "~/lib/commentDraft";
import { MAX_COMMENT_LENGTH, linkifyAndEscape, relativeTime, validateCommentText } from "~/lib/comments";
import { NETWORK_FAILED, POST_FAILED, nextStep, postAfterSignIn, type Step } from "~/lib/signInFlow";
import { Avatar } from "./Avatar";
import { PrimaryButton } from "./PrimaryButton";
import { SignInDialog } from "./SignInDialog";

type Comment = {
  id: string;
  text: string;
  parentId: string | null;
  createdAt: string;
  deleted: boolean;
  handle: string | null;
  avatar: string | null;
  image: string | null;
};

/** The counter stays out of the way until the limit is close enough to matter. */
const COUNT_FROM = MAX_COMMENT_LENGTH - 200;

function charactersLeft(text: string): string {
  return text.length >= COUNT_FROM ? `${(MAX_COMMENT_LENGTH - text.length).toLocaleString("en")} characters left` : "";
}

/**
 * The static HTML has no comments (the page is prerendered), so this starts empty and fetches
 * after the page appears, same as LikeButton. Everyone sees the comment box; the draft is kept in
 * localStorage, and posting without a session (or with an unfinished profile) opens the sign-in
 * dialog instead; once it signs someone in, the draft posts by itself. The draft is cleared only
 * after the server accepts it. Kartikay (the only admin) additionally sees Reply and Delete on
 * every comment, and Remove photo where the author has one — the server re-checks ADMIN_EMAIL on
 * every such request, so these buttons are a convenience, not the real gate.
 */
export function Comments({ slug }: { slug: string }) {
  const { data: session, isPending } = authClient.useSession();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signIn, setSignIn] = useState<{ open: boolean; startAt?: Step }>({ open: false });
  // The latest draft, for code that runs after an await (typing can continue during a request).
  const draftRef = useRef("");
  draftRef.current = draft;
  const postButtonRef = useRef<HTMLButtonElement>(null);

  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [replyPosting, setReplyPosting] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<{ id: string; message: string } | null>(null);
  const [confirmingPhoto, setConfirmingPhoto] = useState<string | null>(null);
  const [removingPhotoId, setRemovingPhotoId] = useState<string | null>(null);
  // The comment the reader just posted (data-new plays its entrance); never set by a load.
  const [newId, setNewId] = useState<string | null>(null);

  // Runs on first load, on "Try again", and after a delete (which can remove or soft-delete).
  // Comments already on screen stay there while it reloads.
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/posts/${slug}/comments`)
      .then((res) => {
        if (!res.ok) throw new Error(`comments failed: ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setComments(data.comments);
        setLoadFailed(false);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, loadAttempt]);

  // The page is prerendered, so the saved draft can only be read once we're in the browser.
  // Anything typed before this runs wins over the saved copy.
  useEffect(() => {
    // Blocked site data: no saved draft to read, and typing just isn't persisted.
    const storage = safeStorage();
    if (storage) setDraft((d) => d || readDraft(storage, slug));
  }, [slug]);

  const reload = () => {
    setNewId(null);
    setLoadAttempt((n) => n + 1);
  };

  function changeDraft(text: string) {
    setDraft(text);
    const storage = safeStorage();
    if (storage) writeDraft(storage, slug, text);
  }

  function requestSignIn(startAt?: Step): void {
    setError(null);
    setSignIn({ open: true, startAt });
  }

  /** Clears the box and the saved copy, unless the reader has typed something new since `posted`. */
  function clearPosted(posted: string) {
    if (draftRef.current !== posted) return;
    setDraft("");
    const storage = safeStorage();
    if (storage) clearDraft(storage, slug);
  }

  /** The dialog signed someone in: post the saved draft, then close. On failure the draft stays. */
  async function postSavedDraft() {
    const text = draftRef.current;
    setPosting(true);
    const result = await postAfterSignIn(() =>
      fetch(`/api/posts/${slug}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      }),
    );
    if (result.ok) {
      setComments((prev) => [...(prev ?? []), result.comment as Comment]);
      setNewId((result.comment as Comment).id);
      clearPosted(text);
      setError(null);
    } else {
      setError(result.message);
    }
    // Same batch: the Post button is enabled again by the time focus returns to it.
    setPosting(false);
    setSignIn({ open: false });
  }

  async function post(e: React.FormEvent) {
    e.preventDefault();
    // Not signed out yet, just not known: wait for the session instead of asking to sign in.
    if (isPending) return;
    const validationError = validateCommentText(draft);
    if (validationError) {
      setError(validationError === "empty" ? "Write something first." : "Keep it under 2,000 characters.");
      return;
    }
    // Signed out → email; signed in with an unfinished profile → straight to the profile step.
    const step = nextStep(session);
    if (step !== "done") {
      requestSignIn(step);
      return;
    }
    const text = draft;
    setPosting(true);
    setError(null);
    try {
      const res = await fetch(`/api/posts/${slug}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          requestSignIn("email");
          return;
        }
        if (res.status === 403 && data.code === "profile-incomplete") {
          requestSignIn("profile");
          return;
        }
        setError(res.status === 429 ? data.error : POST_FAILED);
        return;
      }
      setComments((prev) => [...(prev ?? []), data.comment]);
      setNewId(data.comment.id);
      clearPosted(text);
    } catch {
      setError(NETWORK_FAILED);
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
      setNewId(data.comment.id);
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
    setDeleteError(null);
    try {
      const res = await fetch(`/api/comments/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`delete failed: ${res.status}`);
      setConfirmingDelete(null);
      reload();
    } catch {
      setDeleteError({ id, message: "Couldn’t delete that. Try again." });
    } finally {
      setDeletingId(null);
    }
  }

  /** Admin: clears the author's photo (and deletes the blob), so their pixel avatar shows again. */
  async function removePhoto(c: Comment) {
    setRemovingPhotoId(c.id);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/comments/${c.id}/photo`, { method: "DELETE" });
      if (!res.ok) throw new Error(`remove photo failed: ${res.status}`);
      setConfirmingPhoto(null);
      // Handles are unique, so this clears the photo on every comment by the same reader.
      setComments((prev) => prev?.map((x) => (x.handle === c.handle ? { ...x, image: null } : x)) ?? prev);
    } catch {
      setDeleteError({ id: c.id, message: "Couldn’t remove that photo. Try again." });
    } finally {
      setRemovingPhotoId(null);
    }
  }

  const isAdmin = !!session?.user && !session.user.handle.includes(".");
  // An unfinished profile still has its placeholder handle (new.…): nothing to show as yet.
  const profileComplete = nextStep(session) === "done";
  const now = new Date();
  const topLevel = comments?.filter((c) => c.parentId === null) ?? [];
  const visibleCount = comments?.filter((c) => !c.deleted).length ?? 0;
  const repliesByParent = new Map<string, Comment[]>();
  for (const c of comments ?? []) {
    if (!c.parentId) continue;
    repliesByParent.set(c.parentId, [...(repliesByParent.get(c.parentId) ?? []), c]);
  }

  function renderComment(c: Comment, isReply: boolean) {
    const isAuthor = c.handle !== null && !c.handle.includes(".");
    const replyCount = charactersLeft(replyDraft);
    return (
      <li
        key={c.id}
        className={isReply ? "comment comment--reply" : "comment"}
        data-new={c.id === newId ? "" : undefined}
      >
        <div className="comment__row">
          <Avatar handle={c.deleted ? null : c.handle} avatar={c.avatar} image={c.image} size={28} />
          <div className="comment__body">
            {c.deleted ? (
              <p className="comment__deleted">Comment deleted</p>
            ) : (
              <>
                <p className="comment__meta">
                  <span className="comment__handle">{c.handle}</span>
                  {isAuthor && (
                    <>
                      {" · "}
                      <span className="comment__author-badge">Author</span>
                    </>
                  )}{" "}
                  ·{" "}
                  {relativeTime(new Date(c.createdAt), now)}
                </p>
                {/* Safe: linkifyAndEscape escapes every character of c.text before adding any markup. */}
                <p className="comment__text" dangerouslySetInnerHTML={{ __html: linkifyAndEscape(c.text) }} />
                {isAdmin &&
                  (confirmingDelete === c.id ? (
                    <p className="comment__admin-actions" role="group" aria-label="Confirm delete">
                      <span className="comment__confirm">Delete this comment?</span>
                      <button
                        type="button"
                        className="ilink-btn ilink-btn--danger"
                        disabled={deletingId === c.id}
                        aria-busy={deletingId === c.id || undefined}
                        onClick={() => deleteComment(c.id)}
                      >
                        {deletingId === c.id ? "Deleting…" : "Delete comment"}
                      </button>
                      <button
                        type="button"
                        className="ilink-btn"
                        disabled={deletingId === c.id}
                        onClick={() => {
                          setConfirmingDelete(null);
                          setDeleteError(null);
                        }}
                      >
                        Cancel
                      </button>
                    </p>
                  ) : confirmingPhoto === c.id ? (
                    <p className="comment__admin-actions" role="group" aria-label="Confirm remove photo">
                      <span className="comment__confirm">Remove this reader’s photo?</span>
                      <button
                        type="button"
                        className="ilink-btn ilink-btn--danger"
                        disabled={removingPhotoId === c.id}
                        aria-busy={removingPhotoId === c.id || undefined}
                        onClick={() => removePhoto(c)}
                      >
                        {removingPhotoId === c.id ? "Removing…" : "Remove photo"}
                      </button>
                      <button
                        type="button"
                        className="ilink-btn"
                        disabled={removingPhotoId === c.id}
                        onClick={() => {
                          setConfirmingPhoto(null);
                          setDeleteError(null);
                        }}
                      >
                        Cancel
                      </button>
                    </p>
                  ) : (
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
                        onClick={() => {
                          setConfirmingDelete(c.id);
                          setConfirmingPhoto(null);
                          setDeleteError(null);
                        }}
                      >
                        Delete
                      </button>
                      {c.image && (
                        <button
                          type="button"
                          className="ilink-btn"
                          onClick={() => {
                            setConfirmingPhoto(c.id);
                            setConfirmingDelete(null);
                            setDeleteError(null);
                          }}
                        >
                          Remove photo
                        </button>
                      )}
                    </p>
                  ))}
                {deleteError?.id === c.id && (
                  <p className="auth__error" role="alert">
                    {deleteError.message}
                  </p>
                )}
                {isAdmin && replyingTo === c.id && (
                  <div className="comment-box comment-box--reply">
                    <label htmlFor={`reply-${c.id}`} className="sr-only">
                      Write a reply
                    </label>
                    <textarea
                      id={`reply-${c.id}`}
                      className="field"
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Write a reply…"
                      maxLength={MAX_COMMENT_LENGTH}
                      aria-invalid={replyError ? true : undefined}
                      aria-describedby={`reply-count-${c.id} reply-error-${c.id}`}
                    />
                    <div className="comment-box__row">
                      <span id={`reply-count-${c.id}`} className="comment-box__count">
                        {replyCount}
                      </span>
                      <PrimaryButton disabled={replyPosting} busy={replyPosting} onClick={() => postReply(c.id)}>
                        {replyPosting ? "Posting…" : "Reply"}
                      </PrimaryButton>
                    </div>
                    <p id={`reply-error-${c.id}`} className="auth__error" role="alert">
                      {replyError}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        {!isReply && repliesByParent.has(c.id) && (
          <ul className="comments comments--replies">
            {repliesByParent.get(c.id)!.map((reply) => renderComment(reply, true))}
          </ul>
        )}
      </li>
    );
  }

  return (
    <section className="comments-section" aria-labelledby="comments-h">
      <h2 id="comments-h" className="label">
        Comments{comments ? ` · ${visibleCount}` : ""}
      </h2>

      {loadFailed && !comments ? (
        <p className="comments__status" role="alert">
          Couldn’t load comments.{" "}
          <button type="button" className="ilink-btn" onClick={reload}>
            Try again
          </button>
        </p>
      ) : comments === null ? (
        <p className="comments__status" aria-busy="true">
          Loading comments…
        </p>
      ) : topLevel.length === 0 ? (
        <p className="comments__status">No comments yet.</p>
      ) : (
        <ul className="comments">{topLevel.map((c) => renderComment(c, false))}</ul>
      )}

      <div className="comments__compose">
        {session?.user && profileComplete && (
          <div className="comments__as">
            <Avatar
              handle={session.user.handle}
              avatar={session.user.avatar ?? null}
              image={session.user.image ?? null}
              size={32}
            />
            <p className="auth__status">
              Commenting as <strong>{session.user.handle}</strong> ·{" "}
              <a className="ilink" href="/account">
                Edit profile
              </a>{" "}
              ·{" "}
              <button type="button" className="ilink-btn" onClick={() => authClient.signOut()}>
                Sign out
              </button>
            </p>
          </div>
        )}
        <form className="comment-box" onSubmit={post} noValidate>
          <label htmlFor="comment-text" className="sr-only">
            Write a comment
          </label>
          <textarea
            id="comment-text"
            className="field"
            value={draft}
            onChange={(e) => changeDraft(e.target.value)}
            placeholder="Write your comment…"
            maxLength={MAX_COMMENT_LENGTH}
            aria-invalid={error ? true : undefined}
            aria-describedby="comment-count comment-error"
          />
          <div className="comment-box__row">
            <span id="comment-count" className="comment-box__count">
              {charactersLeft(draft)}
            </span>
            <PrimaryButton ref={postButtonRef} type="submit" disabled={posting || isPending} busy={posting}>
              {posting ? "Posting…" : "Post"}
            </PrimaryButton>
          </div>
          <p id="comment-error" className="auth__error" role="alert">
            {error}
          </p>
        </form>
      </div>

      <SignInDialog
        open={signIn.open}
        startAt={signIn.startAt}
        onClose={() => setSignIn({ open: false })}
        onSignedIn={postSavedDraft}
        returnFocusRef={postButtonRef}
      />
    </section>
  );
}
