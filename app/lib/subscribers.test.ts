import { test } from "node:test";
import assert from "node:assert/strict";
import { selectBatch, signUnsubscribeToken, verifyUnsubscribeToken } from "./subscribers.ts";

test("signUnsubscribeToken and verifyUnsubscribeToken round-trip the user id", () => {
  const token = signUnsubscribeToken("user_123", "secret");
  assert.equal(verifyUnsubscribeToken(token, "secret"), "user_123");
});

test("verifyUnsubscribeToken rejects a token signed with a different secret", () => {
  const token = signUnsubscribeToken("user_123", "secret");
  assert.equal(verifyUnsubscribeToken(token, "a different secret"), null);
});

test("verifyUnsubscribeToken rejects a tampered user id", () => {
  const token = signUnsubscribeToken("user_123", "secret");
  const tampered = token.replace("user_123", "user_456");
  assert.equal(verifyUnsubscribeToken(tampered, "secret"), null);
});

test("verifyUnsubscribeToken rejects a malformed token", () => {
  assert.equal(verifyUnsubscribeToken("not-a-token", "secret"), null);
  assert.equal(verifyUnsubscribeToken("", "secret"), null);
});

test("selectBatch takes up to batchSize subscribers who haven't been sent yet", () => {
  const result = selectBatch(["a", "b", "c", "d"], ["a"], 2);
  assert.deepEqual(result.batch, ["b", "c"]);
  assert.equal(result.remaining, 1);
});

test("selectBatch returns an empty batch once everyone has already been sent", () => {
  const result = selectBatch(["a", "b"], ["a", "b"], 100);
  assert.deepEqual(result.batch, []);
  assert.equal(result.remaining, 0);
});

test("selectBatch takes everyone when the list fits inside the batch size", () => {
  const result = selectBatch(["a", "b", "c"], [], 100);
  assert.deepEqual(result.batch, ["a", "b", "c"]);
  assert.equal(result.remaining, 0);
});
