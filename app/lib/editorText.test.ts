import { test } from "node:test";
import assert from "node:assert/strict";
import { insertLink, insertUploadMarker, removeUploadMarker, resolveUploadMarker, toggleH2 } from "./editorText.ts";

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

// Image upload markers

test("insertUploadMarker puts the marker in a paragraph of its own at the cursor", () => {
  assert.deepEqual(insertUploadMarker("Hello world", 5, 5, "a1"), {
    text: "Hello\n\n![Uploading image…](#upload-a1)\n\n world",
    selectionStart: 40,
    selectionEnd: 40,
  });
});

test("insertUploadMarker needs no padding in an empty post", () => {
  assert.deepEqual(insertUploadMarker("", 0, 0, "a1"), {
    text: "![Uploading image…](#upload-a1)\n\n",
    selectionStart: 33,
    selectionEnd: 33,
  });
});

test("insertUploadMarker adds only the newlines still missing", () => {
  const out = insertUploadMarker("One\n\nTwo", 5, 5, "a1");
  assert.equal(out.text, "One\n\n![Uploading image…](#upload-a1)\n\nTwo");
  assert.equal(insertUploadMarker("One\n", 4, 4, "a1").text, "One\n\n![Uploading image…](#upload-a1)\n\n");
});

test("insertUploadMarker goes after a selection instead of replacing it", () => {
  assert.equal(insertUploadMarker("Hello world", 0, 5, "a1").text, "Hello\n\n![Uploading image…](#upload-a1)\n\n world");
});

test("resolveUploadMarker swaps the marker for the image, with a caption as its title", () => {
  const text = "Before\n\n![Uploading image…](#upload-a1)\n\nAfter";
  const out = resolveUploadMarker(text, "a1", "A cat", "Mochi, asleep", "https://x.example/posts/p/10x10-abcdefgh.webp", 0, 0);
  assert.equal(out?.text, 'Before\n\n![A cat](https://x.example/posts/p/10x10-abcdefgh.webp "Mochi, asleep")\n\nAfter');
});

test("resolveUploadMarker leaves out the title when the caption is empty", () => {
  const out = resolveUploadMarker("![Uploading image…](#upload-a1)", "a1", "A cat", "  ", "https://x.example/p.webp", 0, 0);
  assert.equal(out?.text, "![A cat](https://x.example/p.webp)");
});

test("resolveUploadMarker escapes quotes and brackets", () => {
  const out = resolveUploadMarker("![Uploading image…](#upload-a1)", "a1", "A [big] cat", 'Called "Mochi"', "https://x.example/p.webp", 0, 0);
  assert.equal(out?.text, '![A \\[big\\] cat](https://x.example/p.webp "Called \\"Mochi\\"")');
});

test("resolveUploadMarker replaces the right marker when several uploads run", () => {
  const text = "![Uploading image…](#upload-a1)\n\n![Uploading image…](#upload-a2)";
  const out = resolveUploadMarker(text, "a2", "Two", "", "https://x.example/2.webp", 0, 0);
  assert.equal(out?.text, "![Uploading image…](#upload-a1)\n\n![Two](https://x.example/2.webp)");
});

test("resolveUploadMarker finds the marker after the user kept typing, and keeps the caret in place", () => {
  const text = "Typed before\n\n![Uploading image…](#upload-a1)\n\nand typed after";
  const caret = text.length; // the caret is in the new text, past the marker
  const out = resolveUploadMarker(text, "a1", "Cat", "", "https://x.example/p.webp", caret, caret);
  assert.equal(out?.text, "Typed before\n\n![Cat](https://x.example/p.webp)\n\nand typed after");
  assert.equal(out?.selectionStart, out!.text.length);
});

test("resolveUploadMarker is null when the marker was deleted", () => {
  assert.equal(resolveUploadMarker("gone", "a1", "Cat", "", "https://x.example/p.webp", 0, 0), null);
});

test("removeUploadMarker takes the marker and its padding out", () => {
  const out = removeUploadMarker("One\n\n![Uploading image…](#upload-a1)\n\nTwo", "a1", 0, 0);
  assert.equal(out.text, "One\n\nTwo");
});

test("removeUploadMarker at the ends leaves no stray blank lines", () => {
  assert.equal(removeUploadMarker("![Uploading image…](#upload-a1)\n\nTwo", "a1", 0, 0).text, "Two");
  assert.equal(removeUploadMarker("One\n\n![Uploading image…](#upload-a1)", "a1", 0, 0).text, "One\n\n");
});

test("removeUploadMarker leaves another upload's marker alone", () => {
  const text = "![Uploading image…](#upload-a1)\n\n![Uploading image…](#upload-a2)";
  assert.equal(removeUploadMarker(text, "a1", 0, 0).text, "![Uploading image…](#upload-a2)");
});

test("removeUploadMarker does nothing when the marker is gone", () => {
  assert.deepEqual(removeUploadMarker("text", "a1", 2, 3), { text: "text", selectionStart: 2, selectionEnd: 3 });
});
