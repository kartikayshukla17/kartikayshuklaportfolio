import { test } from "node:test";
import assert from "node:assert/strict";
import { checkRateLimit, toggleLike } from "./likes.ts";

test("toggleLike likes when not currently liked", () => {
  assert.deepEqual(toggleLike(false), { liked: true, delta: 1 });
});

test("toggleLike unlikes when currently liked", () => {
  assert.deepEqual(toggleLike(true), { liked: false, delta: -1 });
});

const LIMIT = { max: 3, windowMs: 10_000 };

test("checkRateLimit allows the first request in a fresh window", () => {
  const { allowed, next } = checkRateLimit(null, 1_000, LIMIT);
  assert.equal(allowed, true);
  assert.deepEqual(next, { count: 1, windowStart: 1_000 });
});

test("checkRateLimit allows requests under the max within the window", () => {
  const { allowed, next } = checkRateLimit({ count: 1, windowStart: 1_000 }, 2_000, LIMIT);
  assert.equal(allowed, true);
  assert.deepEqual(next, { count: 2, windowStart: 1_000 });
});

test("checkRateLimit blocks once the max is exceeded, within the window", () => {
  const { allowed, next } = checkRateLimit({ count: 3, windowStart: 1_000 }, 2_000, LIMIT);
  assert.equal(allowed, false);
  assert.deepEqual(next, { count: 4, windowStart: 1_000 });
});

test("checkRateLimit resets once the window has passed", () => {
  const { allowed, next } = checkRateLimit({ count: 3, windowStart: 1_000 }, 11_001, LIMIT);
  assert.equal(allowed, true);
  assert.deepEqual(next, { count: 1, windowStart: 11_001 });
});

test("checkRateLimit treats the window boundary itself as expired", () => {
  const { allowed } = checkRateLimit({ count: 3, windowStart: 1_000 }, 11_000, LIMIT);
  assert.equal(allowed, true);
});
