import { test } from "node:test";
import assert from "node:assert/strict";
import { nextStep, postAfterSignIn } from "./signInFlow.ts";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

test("nextStep with no session is email", () => {
  assert.equal(nextStep(null), "email");
  assert.equal(nextStep({}), "email");
});

test("nextStep sends an unfinished session to profile", () => {
  assert.equal(nextStep({ user: { profileComplete: false } }), "profile");
});

test("nextStep with a finished profile is done", () => {
  assert.equal(nextStep({ user: { profileComplete: true } }), "done");
});

test("postAfterSignIn keeps the draft on failure", async () => {
  assert.deepEqual(await postAfterSignIn(async () => json(429, { error: "Slow down" })), {
    ok: false,
    message: "Slow down",
  });
});

test("postAfterSignIn ok on 200", async () => {
  const comment = { id: "c1", text: "hi" };
  assert.deepEqual(await postAfterSignIn(async () => json(200, { comment })), { ok: true, comment });
});

test("postAfterSignIn reports other failures and network errors", async () => {
  assert.deepEqual(await postAfterSignIn(async () => json(500, { error: "boom" })), {
    ok: false,
    message: "Couldn’t post that. Try again.",
  });
  assert.deepEqual(
    await postAfterSignIn(async () => {
      throw new TypeError("Failed to fetch");
    }),
    { ok: false, message: "Couldn’t reach the server. Check your connection and try again." },
  );
});
