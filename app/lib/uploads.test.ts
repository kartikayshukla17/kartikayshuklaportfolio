import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_ENCODED_BYTES,
  MAX_SOURCE_BYTES,
  fitWithin,
  imageSizeFromUrl,
  coverPathname,
  inlineImagePathname,
  isAllowedUploadPathname,
  isCoverPathname,
  isOwnCoverUrl,
  sourceFileProblem,
} from "./uploads.ts";

const ID = "0b9f6a52-4c1e-4f0e-9d0a-7f3c2d1e8a11";

test("allows an inline image path for this post, as webp or jpg", () => {
  assert.equal(isAllowedUploadPathname(`posts/${ID}/1200x800-aB3dE5gH7k.webp`, ID), true);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/640x480-aB3dE5gH7kZ.jpg`, ID), true);
});

test("refuses other extensions", () => {
  assert.equal(isAllowedUploadPathname(`posts/${ID}/1200x800-aB3dE5gH7k.png`, ID), false);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/1200x800-aB3dE5gH7k.svg`, ID), false);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/1200x800-aB3dE5gH7k`, ID), false);
});

test("refuses traversal and extra segments", () => {
  assert.equal(isAllowedUploadPathname(`posts/${ID}/../x/1200x800-aB3dE5gH7k.webp`, ID), false);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/sub/1200x800-aB3dE5gH7k.webp`, ID), false);
  assert.equal(isAllowedUploadPathname(`/posts/${ID}/1200x800-aB3dE5gH7k.webp`, ID), false);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/1200x800-aB3dE5gH7k.webp/`, ID), false);
});

test("refuses zero and absurd sizes", () => {
  assert.equal(isAllowedUploadPathname(`posts/${ID}/0x800-aB3dE5gH7k.webp`, ID), false);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/800x0-aB3dE5gH7k.webp`, ID), false);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/2001x800-aB3dE5gH7k.webp`, ID), false);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/800x20001-aB3dE5gH7k.webp`, ID), false);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/0800x800-aB3dE5gH7k.webp`, ID), false);
});

test("refuses another post's id", () => {
  assert.equal(isAllowedUploadPathname(`posts/other-id/1200x800-aB3dE5gH7k.webp`, ID), false);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/1200x800-aB3dE5gH7k.webp`, "other-id"), false);
});

test("refuses a missing or short random part", () => {
  assert.equal(isAllowedUploadPathname(`posts/${ID}/1200x800.webp`, ID), false);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/1200x800-.webp`, ID), false);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/1200x800-abc.webp`, ID), false);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/1200x800-ab_cd-efgh.webp`, ID), false);
});

test("builds the inline pathname the route accepts", () => {
  const path = inlineImagePathname(ID, 1200, 800, "aB3dE5gH7k", "webp");
  assert.equal(path, `posts/${ID}/1200x800-aB3dE5gH7k.webp`);
  assert.equal(isAllowedUploadPathname(path, ID), true);
});

test("limits: content types, 4 MB encoded, 5 MB source", () => {
  assert.deepEqual([...ALLOWED_IMAGE_TYPES], ["image/webp", "image/jpeg"]);
  assert.equal(MAX_ENCODED_BYTES, 4194304);
  assert.equal(MAX_SOURCE_BYTES, 5242880);
});

test("fitWithin shrinks to 2000 wide, keeping the ratio", () => {
  assert.deepEqual(fitWithin(4000, 3000), { width: 2000, height: 1500 });
  assert.deepEqual(fitWithin(3001, 1000), { width: 2000, height: 666 });
});

test("fitWithin never enlarges", () => {
  assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 });
  assert.deepEqual(fitWithin(2000, 1000), { width: 2000, height: 1000 });
});

test("fitWithin keeps at least one pixel", () => {
  assert.deepEqual(fitWithin(10000, 2), { width: 2000, height: 1 });
});

test("imageSizeFromUrl reads width and height from an inline path", () => {
  assert.deepEqual(
    imageSizeFromUrl(`https://abc123.public.blob.vercel-storage.com/posts/${ID}/1200x800-aB3dE5gH7k.webp`),
    { width: 1200, height: 800 },
  );
});

test("imageSizeFromUrl gives null for anything else", () => {
  assert.equal(imageSizeFromUrl("https://abc123.public.blob.vercel-storage.com/avatars/x.webp"), null);
  assert.equal(imageSizeFromUrl("not a url"), null);
  assert.equal(imageSizeFromUrl(`https://h.example/posts/${ID}/0x800-aB3dE5gH7k.webp`), null);
});

test("sourceFileProblem refuses a file that isn't an image", () => {
  assert.equal(sourceFileProblem({ type: "application/pdf", size: 1000 }), "That file isn’t an image");
});

test("sourceFileProblem refuses an original over 5 MB, and says so", () => {
  assert.equal(sourceFileProblem({ type: "image/jpeg", size: 6 * 1024 * 1024 }), "That image is over 5 MB. Pick a smaller one");
});

test("sourceFileProblem lets 5 MB exactly, an image, and an unnamed type (HEIC) through", () => {
  assert.equal(sourceFileProblem({ type: "image/png", size: 5242880 }), null);
  assert.equal(sourceFileProblem({ type: "image/heic", size: 1000 }), null);
  assert.equal(sourceFileProblem({ type: "", size: 1000 }), null);
});

const HOST = "abc123.public.blob.vercel-storage.com";

test("allows the cover path for this post: cover-1200x630-<random>.jpg", () => {
  assert.equal(coverPathname(ID, "aB3dE5gH7kZ9"), `posts/${ID}/cover-1200x630-aB3dE5gH7kZ9.jpg`);
  assert.equal(isAllowedUploadPathname(`posts/${ID}/cover-1200x630-aB3dE5gH7k.jpg`, ID), true);
  assert.equal(isCoverPathname(`posts/${ID}/cover-1200x630-aB3dE5gH7k.jpg`, ID), true);
});

test("refuses cover paths with the wrong size, extension, random part, post or shape", () => {
  const bad = [
    `posts/${ID}/cover-1200x631-aB3dE5gH7k.jpg`,
    `posts/${ID}/cover-600x315-aB3dE5gH7k.jpg`,
    `posts/${ID}/cover-1200x630-aB3dE5gH7k.webp`,
    `posts/${ID}/cover-1200x630-.jpg`,
    `posts/${ID}/cover-1200x630.jpg`,
    `posts/${ID}/cover-1200x630-short.jpg`,
    `posts/${ID}/cover-1200x630-aB3dE5gH7k-x.jpg`,
    `posts/${ID}/extra/cover-1200x630-aB3dE5gH7k.jpg`,
    `posts/other-post/cover-1200x630-aB3dE5gH7k.jpg`,
    `posts/${ID}/Cover-1200x630-aB3dE5gH7k.jpg`,
  ];
  for (const p of bad) assert.equal(isAllowedUploadPathname(p, ID), false, p);
  for (const p of bad) assert.equal(isCoverPathname(p, ID), false, p);
});

test("an inline image path is not a cover path", () => {
  assert.equal(isCoverPathname(`posts/${ID}/1200x630-aB3dE5gH7k.jpg`, ID), false);
});

test("isOwnCoverUrl: https, our store's host, this post's cover path", () => {
  const url = `https://${HOST}/posts/${ID}/cover-1200x630-aB3dE5gH7k.jpg`;
  assert.equal(isOwnCoverUrl(url, ID, HOST), true);
  assert.equal(isOwnCoverUrl(url, "another", HOST), false);
  assert.equal(isOwnCoverUrl(url, ID, "evil.example.com"), false);
  assert.equal(isOwnCoverUrl(url, ID, null), false);
  assert.equal(isOwnCoverUrl(url.replace("https:", "http:"), ID, HOST), false);
  assert.equal(isOwnCoverUrl(`https://user:pw@${HOST}/posts/${ID}/cover-1200x630-aB3dE5gH7k.jpg`, ID, HOST), false);
  assert.equal(isOwnCoverUrl(`${url}?x=1`, ID, HOST), false);
  assert.equal(isOwnCoverUrl(`https://${HOST}/posts/${ID}/1200x630-aB3dE5gH7k.jpg`, ID, HOST), false);
  assert.equal(isOwnCoverUrl("not a url", ID, HOST), false);
  assert.equal(isOwnCoverUrl(null, ID, HOST), false);
});
