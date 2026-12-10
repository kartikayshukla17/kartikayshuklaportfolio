import { test } from "node:test";
import assert from "node:assert/strict";
import { squareCrop } from "./avatarImage.ts";

test("squareCrop centres a landscape image", () => {
  assert.deepEqual(squareCrop(400, 200), { sx: 100, sy: 0, size: 200 });
});

test("squareCrop centres a portrait image", () => {
  assert.deepEqual(squareCrop(200, 400), { sx: 0, sy: 100, size: 200 });
});

test("squareCrop keeps a square image whole", () => {
  assert.deepEqual(squareCrop(300, 300), { sx: 0, sy: 0, size: 300 });
});

test("squareCrop lands on whole pixels for an odd difference", () => {
  assert.deepEqual(squareCrop(301, 200), { sx: 50, sy: 0, size: 200 });
});

test("avatarExtension names the two encodings the upload accepts", async () => {
  const { avatarExtension } = await import("./avatarImage.ts");
  assert.equal(avatarExtension("image/webp"), "webp");
  assert.equal(avatarExtension("image/jpeg"), "jpg");
  assert.equal(avatarExtension("image/png"), null);
  assert.equal(avatarExtension(""), null);
});
