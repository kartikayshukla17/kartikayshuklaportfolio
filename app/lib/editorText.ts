import { UPLOAD_MARKER_URL_PREFIX } from "./uploads.ts";

/** Text edits for the editor's toolbar. Pure: text and selection in, text and selection out. */
export type TextEdit = { text: string; selectionStart: number; selectionEnd: number };

/** Wraps the selection in `[…](url)` and selects `url`, ready to be typed over. */
export function insertLink(text: string, start: number, end: number): TextEdit {
  const label = text.slice(start, end) || "text";
  const before = text.slice(0, start);
  const after = text.slice(end);
  const urlStart = start + label.length + 3; // "[" + label + "]("
  return { text: `${before}[${label}](url)${after}`, selectionStart: urlStart, selectionEnd: urlStart + 3 };
}

const H2 = "## ";

/** Toggles `## ` at the start of the line holding the selection's start. */
export function toggleH2(text: string, start: number, end: number): TextEdit {
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  if (text.startsWith(H2, lineStart)) {
    const shift = (n: number) => Math.max(lineStart, n - H2.length);
    return {
      text: text.slice(0, lineStart) + text.slice(lineStart + H2.length),
      selectionStart: shift(start),
      selectionEnd: shift(end),
    };
  }
  return {
    text: text.slice(0, lineStart) + H2 + text.slice(lineStart),
    selectionStart: start + H2.length,
    selectionEnd: end + H2.length,
  };
}

const UPLOAD_LABEL = "Uploading image…";

/** The placeholder for one running upload. The id makes it unique, so it can be found again wherever the text has moved to. */
function uploadMarker(id: string): string {
  return `![${UPLOAD_LABEL}](${UPLOAD_MARKER_URL_PREFIX}${id})`;
}

const countLeading = (s: string) => /^\n*/.exec(s)![0].length;
const countTrailing = (s: string) => /\n*$/.exec(s)![0].length;

/**
 * Puts the upload marker in a paragraph of its own after the selection (an image only becomes a
 * figure when it is alone), and leaves the caret on the line after it, so typing carries on.
 */
export function insertUploadMarker(text: string, start: number, end: number, id: string): TextEdit {
  const before = text.slice(0, end);
  const after = text.slice(end);
  const lead = before === "" ? "" : "\n".repeat(Math.max(0, 2 - countTrailing(before)));
  const trail = "\n".repeat(Math.max(0, 2 - countLeading(after)));
  const marker = uploadMarker(id);
  const caret = before.length + lead.length + marker.length + 2;
  return { text: before + lead + marker + trail + after, selectionStart: caret, selectionEnd: caret };
}

/** Replaces text[from, to) and keeps a selection pointing at the same words. */
function replaceRange(text: string, from: number, to: number, replacement: string, selStart: number, selEnd: number): TextEdit {
  const delta = replacement.length - (to - from);
  const map = (pos: number) => (pos <= from ? pos : pos >= to ? pos + delta : from + replacement.length);
  return { text: text.slice(0, from) + replacement + text.slice(to), selectionStart: map(selStart), selectionEnd: map(selEnd) };
}

/** Markdown-escapes `[`, `]` and `\` in alt text. */
const escapeAlt = (s: string) => s.replace(/[\\[\]]/g, "\\$&");
const escapeTitle = (s: string) => s.replace(/[\\"]/g, "\\$&");

/**
 * Swaps the marker for `![alt](url "caption")` (no title when the caption is empty). Found by its
 * id, not by position, because the writer may have kept typing. Null when the marker is gone.
 */
export function resolveUploadMarker(
  text: string,
  id: string,
  alt: string,
  caption: string,
  url: string,
  selStart: number,
  selEnd: number,
): TextEdit | null {
  const marker = uploadMarker(id);
  const i = text.indexOf(marker);
  if (i === -1) return null;
  const title = caption.trim();
  const image = `![${escapeAlt(alt.trim())}](${url}${title ? ` "${escapeTitle(title)}"` : ""})`;
  return replaceRange(text, i, i + marker.length, image, selStart, selEnd);
}

/** Takes the marker out, and the blank lines that padded it, leaving the text around it as it was. Null when the marker is already gone, so the caller changes nothing. */
export function removeUploadMarker(text: string, id: string, selStart: number, selEnd: number): TextEdit | null {
  const marker = uploadMarker(id);
  const i = text.indexOf(marker);
  if (i === -1) return null;
  const before = text.slice(0, i);
  const after = text.slice(i + marker.length);
  const trailing = countTrailing(before);
  const leading = countLeading(after);
  // At the very start nothing should be left; elsewhere keep one blank line between the neighbours.
  const strip = before === "" ? leading : after === "" ? 0 : Math.max(0, Math.min(leading, trailing + leading - 2));
  return replaceRange(text, i, i + marker.length + strip, "", selStart, selEnd);
}
