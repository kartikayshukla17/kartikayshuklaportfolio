import assert from "node:assert/strict";
import { test } from "node:test";
import { postCardPath } from "./postCard.ts";

const post = { slug: "ai-made-the-screen-cheap", title: "AI made the screen cheap", description: "Anyone can generate an interface now.", authorName: "Kartikay Shukla" };

test("the card lives under the post's own address, as a PNG with a version", () => {
  assert.match(postCardPath(post), /^\/blog\/ai-made-the-screen-cheap\/card\.png\?v=[0-9a-z]+$/);
});

test("the same text gives the same address, so scrapers and the CDN keep their copy", () => {
  assert.equal(postCardPath(post), postCardPath({ ...post }));
});

test("a change to anything printed on the card gives a new address, so no one sees the old card", () => {
  const base = postCardPath(post);
  assert.notEqual(postCardPath({ ...post, title: "AI made the screen cheaper" }), base);
  assert.notEqual(postCardPath({ ...post, description: "Anyone can generate an interface." }), base);
  assert.notEqual(postCardPath({ ...post, authorName: "Someone Else" }), base);
});
