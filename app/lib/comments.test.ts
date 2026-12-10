import { test } from "node:test";
import assert from "node:assert/strict";
import { commentGate, commentVisibility, linkifyAndEscape, relativeTime, validateCommentText } from "./comments.ts";

test("validateCommentText rejects an empty or whitespace-only comment", () => {
  assert.equal(validateCommentText(""), "empty");
  assert.equal(validateCommentText("   \n  "), "empty");
});

test("validateCommentText rejects a comment over 2000 characters", () => {
  assert.equal(validateCommentText("a".repeat(2001)), "too-long");
});

test("validateCommentText accepts a comment at exactly the 2000-character limit", () => {
  assert.equal(validateCommentText("a".repeat(2000)), null);
});

test("validateCommentText accepts an ordinary comment", () => {
  assert.equal(validateCommentText("Nice post!"), null);
});

test("linkifyAndEscape escapes HTML so a script tag shows as plain text", () => {
  assert.equal(
    linkifyAndEscape("<script>alert(1)</script>"),
    "&lt;script&gt;alert(1)&lt;/script&gt;",
  );
});

test("linkifyAndEscape turns a bare URL into a nofollow ugc link", () => {
  assert.equal(
    linkifyAndEscape("See https://example.com/path for more"),
    'See <a href="https://example.com/path" rel="nofollow ugc">https://example.com/path</a> for more',
  );
});

test("linkifyAndEscape drops trailing sentence punctuation from the link", () => {
  assert.equal(
    linkifyAndEscape("Read https://example.com."),
    'Read <a href="https://example.com" rel="nofollow ugc">https://example.com</a>.',
  );
});

test("linkifyAndEscape keeps line breaks as <br />", () => {
  assert.equal(linkifyAndEscape("line one\nline two"), "line one<br />line two");
});

test("relativeTime describes recent times in minutes, hours, and days", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  assert.equal(relativeTime(new Date("2026-12-09T11:59:30Z"), now), "just now");
  assert.equal(relativeTime(new Date("2026-12-09T11:45:00Z"), now), "15 minutes ago");
  assert.equal(relativeTime(new Date("2026-12-09T09:00:00Z"), now), "3 hours ago");
  assert.equal(relativeTime(new Date("2026-12-07T12:00:00Z"), now), "2 days ago");
});

test("relativeTime uses singular units for exactly one", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  assert.equal(relativeTime(new Date("2026-12-09T11:00:00Z"), now), "1 hour ago");
  assert.equal(relativeTime(new Date("2026-12-08T12:00:00Z"), now), "1 day ago");
});

test("commentVisibility shows an undeleted comment as normal", () => {
  assert.equal(commentVisibility(false, false), "normal");
  assert.equal(commentVisibility(false, true), "normal");
});

test("commentVisibility turns a deleted comment with a reply into a marker, so the reply still reads", () => {
  assert.equal(commentVisibility(true, true), "deleted");
});

test("commentVisibility hides a deleted comment with no reply entirely", () => {
  assert.equal(commentVisibility(true, false), "hidden");
});

test("commentGate refuses an unfinished profile", () => {
  assert.equal(commentGate({ profileComplete: false }), "profile-incomplete");
});

test("commentGate allows a finished one", () => {
  assert.equal(commentGate({ profileComplete: true }), null);
});

import { publicComment } from "./comments.ts";

const HOST = "abc123.public.blob.vercel-storage.com";

test("publicComment drops the author id", () => {
  const out = publicComment({ id: "c1", authorId: "u1", image: null }, HOST);
  assert.deepEqual(out, { id: "c1", image: null });
  assert.equal("authorId" in out, false);
});

test("publicComment keeps a photo only when it is the author's own upload to our store", () => {
  const own = `https://${HOST}/avatars/u1.webp`;
  assert.equal(publicComment({ id: "c1", authorId: "u1", image: own }, HOST).image, own);
  assert.equal(publicComment({ id: "c1", authorId: "u2", image: own }, HOST).image, null);
  assert.equal(publicComment({ id: "c1", authorId: "u1", image: "https://evil.example/x.png" }, HOST).image, null);
  assert.equal(publicComment({ id: "c1", authorId: "u1", image: own }, null).image, null);
  assert.equal(publicComment({ id: "c1", authorId: null, image: own }, HOST).image, null);
});
