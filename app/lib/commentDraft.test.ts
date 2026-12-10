import { test } from "node:test";
import assert from "node:assert/strict";
import { clearDraft, draftKey, readDraft, writeDraft } from "./commentDraft.ts";

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

test("draft survives a reload", () => {
  const s = memoryStorage();
  writeDraft(s, "post-a", "hello");
  assert.equal(readDraft(s, "post-a"), "hello");
  assert.equal(draftKey("post-a"), "comment-draft:post-a");
});

test("empty draft removes the key", () => {
  const s = memoryStorage();
  writeDraft(s, "post-a", "hello");
  writeDraft(s, "post-a", "");
  assert.equal(s.m.has("comment-draft:post-a"), false);
  writeDraft(s, "post-a", "again");
  clearDraft(s, "post-a");
  assert.equal(readDraft(s, "post-a"), "");
});

test("drafts are per post", () => {
  const s = memoryStorage();
  writeDraft(s, "a", "one");
  writeDraft(s, "b", "two");
  assert.equal(readDraft(s, "a"), "one");
  assert.equal(readDraft(s, "b"), "two");
});

test("storage that throws reads as empty", () => {
  const boom = () => {
    throw new Error("denied");
  };
  const s = { getItem: boom, setItem: boom, removeItem: boom };
  assert.equal(readDraft(s, "a"), "");
  assert.doesNotThrow(() => writeDraft(s, "a", "x"));
  assert.doesNotThrow(() => writeDraft(s, "a", ""));
  assert.doesNotThrow(() => clearDraft(s, "a"));
});
