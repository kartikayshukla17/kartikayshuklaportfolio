import { test } from "node:test";
import assert from "node:assert/strict";
import { insertLink, toggleH2 } from "./editorText.ts";

test("insertLink wraps the selection and selects the url", () => {
  const out = insertLink("see docs here", 4, 8);
  assert.deepEqual(out, { text: "see [docs](url) here", selectionStart: 11, selectionEnd: 14 });
});

test("insertLink with nothing selected inserts a placeholder label and selects the url", () => {
  const out = insertLink("ab", 1, 1);
  assert.deepEqual(out, { text: "a[text](url)b", selectionStart: 8, selectionEnd: 11 });
});

test("toggleH2 adds '## ' to the current line and keeps the cursor on the same character", () => {
  const out = toggleH2("one\ntwo\nthree", 5, 5);
  assert.deepEqual(out, { text: "one\n## two\nthree", selectionStart: 8, selectionEnd: 8 });
});

test("toggleH2 removes '## ' when the line already has it", () => {
  const out = toggleH2("one\n## two\nthree", 9, 9);
  assert.deepEqual(out, { text: "one\ntwo\nthree", selectionStart: 6, selectionEnd: 6 });
});

test("toggleH2 on the first line, and with the cursor inside the marker", () => {
  assert.deepEqual(toggleH2("title", 0, 0), { text: "## title", selectionStart: 3, selectionEnd: 3 });
  assert.deepEqual(toggleH2("## title", 1, 1), { text: "title", selectionStart: 0, selectionEnd: 0 });
});
