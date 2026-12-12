import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidSlug, slugify } from "./slug.ts";

test("slugify lowercases and joins words with hyphens", () => {
  assert.equal(slugify("Why I Moved Down The Stack"), "why-i-moved-down-the-stack");
});

test("slugify strips accents to ASCII", () => {
  assert.equal(slugify("Café déjà vu — naïve"), "cafe-deja-vu-naive");
});

test("slugify drops punctuation and collapses separators", () => {
  assert.equal(slugify("  Hello,   world!! (v2) -- ok?  "), "hello-world-v2-ok");
});

test("slugify keeps digits", () => {
  assert.equal(slugify("10 things in 2026"), "10-things-in-2026");
});

test("slugify of nothing sluggable is empty", () => {
  assert.equal(slugify("!!! ???"), "");
});

test("slugify cuts at 80 characters without leaving a trailing hyphen", () => {
  const out = slugify(`${"a".repeat(79)} bbb`);
  assert.equal(out, "a".repeat(79));
  assert.equal(slugify("word ".repeat(40)).length <= 80, true);
});

test("isValidSlug accepts lowercase words joined by single hyphens", () => {
  assert.equal(isValidSlug("why-claude-code-compacts-early"), true);
  assert.equal(isValidSlug("untitled-a1b2"), true);
  assert.equal(isValidSlug("a"), true);
});

test("isValidSlug refuses empty, uppercase, spaces, doubled or edge hyphens, and anything over 80", () => {
  for (const bad of ["", "Hello", "a b", "a--b", "-a", "a-", "a_b", "é"]) assert.equal(isValidSlug(bad), false, bad);
  assert.equal(isValidSlug("a".repeat(81)), false);
  assert.equal(isValidSlug("a".repeat(80)), true);
});
