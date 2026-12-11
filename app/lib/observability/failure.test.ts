import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpError, shouldReport } from "./failure.ts";

test("5xx is reported, 4xx is not", () => {
  assert.equal(shouldReport(new HttpError(500, "like"), true), true);
  assert.equal(shouldReport(new HttpError(503, "like"), true), true);
  assert.equal(shouldReport(new HttpError(400, "like"), true), false);
  assert.equal(shouldReport(new HttpError(429, "like"), true), false);
});

test("HttpError carries its status and a readable message", () => {
  const err = new HttpError(502, "like");
  assert.equal(err.status, 502);
  assert.equal(err.message, "like failed: 502");
  assert.ok(err instanceof Error);
});

test("better-auth error objects are judged by their status", () => {
  assert.equal(shouldReport({ status: 500, message: "x" }, true), true);
  assert.equal(shouldReport({ status: 401, message: "x" }, true), false);
});

test("nothing is reported while offline", () => {
  assert.equal(shouldReport(new TypeError("Failed to fetch"), false), false);
  assert.equal(shouldReport(new HttpError(500, "like"), false), false);
});

test("aborted requests are not reported", () => {
  assert.equal(shouldReport(new DOMException("x", "AbortError"), true), false);
});

test("unexpected exceptions online are reported", () => {
  assert.equal(shouldReport(new TypeError("Failed to fetch"), true), true);
  assert.equal(shouldReport(new Error("boom"), true), true);
});
