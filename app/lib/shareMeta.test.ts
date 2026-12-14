import assert from "node:assert/strict";
import { test } from "node:test";
import { shareTags } from "./shareMeta.ts";

const SITE = "https://kartikayshukla.vercel.app";

function tag(tags: { property?: string; name?: string; content: string }[], key: string) {
  return tags.find((t) => t.property === key || t.name === key)?.content;
}

test("a page without its own image gets the site card, sized, with its alt text and both card tags", () => {
  const tags = shareTags({ site: SITE, path: "/blog" });
  assert.equal(tag(tags, "og:url"), "https://kartikayshukla.vercel.app/blog");
  assert.equal(tag(tags, "og:image"), "https://kartikayshukla.vercel.app/portfolio-card.jpg");
  assert.equal(tag(tags, "twitter:image"), "https://kartikayshukla.vercel.app/portfolio-card.jpg");
  assert.equal(tag(tags, "og:image:width"), "1200");
  assert.equal(tag(tags, "og:image:height"), "630");
  assert.ok(tag(tags, "og:image:alt"));
  assert.equal(tag(tags, "twitter:card"), "summary_large_image");
  assert.equal(tag(tags, "og:site_name"), "Kartikay Shukla");
});

test("the home page's URL is the bare origin", () => {
  assert.equal(tag(shareTags({ site: SITE, path: "/" }), "og:url"), "https://kartikayshukla.vercel.app/");
});

test("a post's cover replaces the site card, with the cover's alt text", () => {
  const cover = { url: "https://store.public.blob.vercel-storage.com/posts/p1/cover.jpg", alt: "A phone on a desk" };
  const tags = shareTags({ site: SITE, path: "/blog/a-post", image: cover });
  assert.equal(tag(tags, "og:image"), cover.url);
  assert.equal(tag(tags, "twitter:image"), cover.url);
  assert.equal(tag(tags, "og:image:alt"), "A phone on a desk");
  assert.equal(tag(tags, "twitter:image:alt"), "A phone on a desk");
  assert.equal(tag(tags, "og:image:width"), "1200");
});
