import { isOwnAvatarUrl } from "./auth.ts";

export const MAX_COMMENT_LENGTH = 2000;

export type CommentError = "empty" | "too-long";

export const COMMENT_ERROR_TEXT: Record<CommentError, string> = {
  empty: "Write something first.",
  "too-long": "Keep it under 2,000 characters.",
};

export function validateCommentText(text: string): CommentError | null {
  if (!text.trim()) return "empty";
  if (text.length > MAX_COMMENT_LENGTH) return "too-long";
  return null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const URL_RE = /https?:\/\/[^\s<]+/g;
const TRAILING_PUNCTUATION_RE = /[.,;:!?)\]]+$/;

/**
 * Escapes HTML (so `<script>` etc. render as text, never as markup), turns bare URLs into
 * `rel="nofollow ugc"` links, and keeps line breaks as `<br />`. Safe to drop straight into
 * `dangerouslySetInnerHTML` since every character of the original text is escaped first.
 */
export function linkifyAndEscape(text: string): string {
  const escaped = escapeHtml(text);
  const linked = escaped.replace(URL_RE, (match) => {
    const trailing = match.match(TRAILING_PUNCTUATION_RE)?.[0] ?? "";
    const url = trailing ? match.slice(0, -trailing.length) : match;
    return `<a href="${url}" rel="nofollow ugc">${url}</a>${trailing}`;
  });
  return linked.replace(/\n/g, "<br />");
}

/**
 * A deleted comment with a reply stays as a "comment deleted" marker so the reply still reads
 * in context; a deleted comment with no reply disappears entirely (the loader shouldn't even
 * return it).
 */
export function commentVisibility(deleted: boolean, hasReply: boolean): "normal" | "deleted" | "hidden" {
  if (!deleted) return "normal";
  return hasReply ? "deleted" : "hidden";
}

/**
 * A comment row as the public API returns it: the author's id (selected only for this check)
 * is dropped, and the photo is kept only when it's that author's own upload to our Blob store,
 * so a URL that reached the user row some other way is never shown.
 */
export function publicComment<T extends { authorId: string | null; image: string | null }>(
  row: T,
  storeHost: string | null,
): Omit<T, "authorId"> {
  const { authorId, ...rest } = row;
  return { ...rest, image: authorId && isOwnAvatarUrl(row.image, authorId, storeHost) ? row.image : null };
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "just now", "15 minutes ago", "3 hours ago", "2 days ago" — relative to `now`. */
export function relativeTime(date: Date, now: Date): string {
  const ms = now.getTime() - date.getTime();
  if (ms < MINUTE) return "just now";
  if (ms < HOUR) {
    const minutes = Math.floor(ms / MINUTE);
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }
  if (ms < DAY) {
    const hours = Math.floor(ms / HOUR);
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }
  const days = Math.floor(ms / DAY);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** Comments need a finished profile (the handle shown on them); an email-only account is refused. */
export function commentGate(user: { profileComplete: boolean }): null | "profile-incomplete" {
  return user.profileComplete ? null : "profile-incomplete";
}
