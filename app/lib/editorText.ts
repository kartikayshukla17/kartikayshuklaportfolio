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
