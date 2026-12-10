import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAvatarSettings, serializeAvatarSettings } from "./avatar.ts";

test("parseAvatarSettings falls back to the handle seed", () => {
  for (const raw of [null, undefined, "{", "[]"]) {
    assert.deepEqual(parseAvatarSettings(raw, "priya.stripe"), { seed: "priya.stripe", options: {} });
  }
});

test("parseAvatarSettings drops unknown keys", () => {
  const raw = JSON.stringify({ seed: "abc", options: { hair: ["short01"], evil: ["x"] } });
  assert.deepEqual(parseAvatarSettings(raw, "h.c"), { seed: "abc", options: { hair: ["short01"] } });
});

test("parseAvatarSettings refuses over 1 KB", () => {
  const raw = JSON.stringify({ seed: "abc", options: { hair: ["x".repeat(1100)] } });
  assert.deepEqual(parseAvatarSettings(raw, "h.c"), { seed: "h.c", options: {} });
});

test("serializeAvatarSettings throws on unknown keys", () => {
  assert.throws(() => serializeAvatarSettings({ seed: "a", options: { evil: ["x"] } }));
});
