import assert from "node:assert/strict";
import { test } from "node:test";
import { shareLinks } from "./share.ts";

test("X gets the title as text and the post URL tagged x, both encoded", () => {
  const { x } = shareLinks("https://example.com/blog/a-post", "Why 40% & not 90%?");
  const parsed = new URL(x);
  assert.equal(parsed.origin + parsed.pathname, "https://x.com/intent/post");
  assert.equal(parsed.searchParams.get("text"), "Why 40% & not 90%?");
  assert.equal(parsed.searchParams.get("url"), "https://example.com/blog/a-post?utm_source=x");
});

test("LinkedIn opens the composer with the title and the URL, tagged linkedin, typed in", () => {
  const { linkedin } = shareLinks("https://example.com/blog/a-post?ref=1", "Why 40%?");
  const parsed = new URL(linkedin);
  assert.equal(parsed.origin + parsed.pathname, "https://www.linkedin.com/feed/");
  assert.equal(parsed.searchParams.get("shareActive"), "true");
  assert.equal(parsed.searchParams.get("text"), "Why 40%?\n\nhttps://example.com/blog/a-post?ref=1&utm_source=linkedin");
});

test("copy link is tagged copy", () => {
  assert.equal(shareLinks("https://example.com/blog/a-post", "t").copy, "https://example.com/blog/a-post?utm_source=copy");
});
