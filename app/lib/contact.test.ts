import { test } from "node:test";
import assert from "node:assert/strict";
import { describeErrors, mailtoFor, sendLetter, validate } from "./contact.ts";

const TO = "me@example.com";

function form(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

const full = { name: "Asha", company: "Acme", email: "asha@acme.io", topic: "A freelance build", message: "A dashboard by May" };

test("validate names every missing field", () => {
  const errors = validate({ name: "", company: "", email: "", topic: "", message: "" });
  assert.deepEqual(errors.map((e) => e.field), ["name", "email", "message"]);
  assert.equal(describeErrors(errors), "Still needed: your name, your email and a line about what you need.");
});

test("validate rejects an email without a domain", () => {
  const errors = validate({ ...full, email: "asha@" });
  assert.deepEqual(errors.map((e) => e.field), ["email"]);
});

test("invalid letters are not sent", async () => {
  let called = false;
  const res = await sendLetter(form({ ...full, name: "" }), {
    accessKey: "k",
    to: TO,
    fetchImpl: (async () => { called = true; return new Response(null, { status: 200 }); }) as typeof fetch,
  });
  assert.equal(res.status, "invalid");
  assert.equal(called, false);
});

test("the honeypot drops the letter silently", async () => {
  const res = await sendLetter(form({ ...full, botcheck: "on" }), { accessKey: "k", to: TO });
  assert.equal(res.status, "ignored");
});

test("without an access key it falls back to mailto with the letter filled in", async () => {
  const res = await sendLetter(form(full), { to: TO });
  assert.equal(res.status, "mailto");
  assert.ok(res.status === "mailto" && res.href.startsWith(`mailto:${TO}?subject=`));
  const href = mailtoFor(full, TO);
  assert.match(decodeURIComponent(href), /Topic: A freelance build\nCompany: Acme\n\nA dashboard by May/);
});

test("with a key it posts to Web3Forms and reports the result", async () => {
  let body: any;
  const ok = await sendLetter(form(full), {
    accessKey: "key-123",
    to: TO,
    fetchImpl: (async (_url: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch,
  });
  assert.deepEqual(ok, { status: "sent", email: "asha@acme.io" });
  assert.equal(body.access_key, "key-123");
  assert.equal(body.subject, "Portfolio: A freelance build from Asha");

  const failed = await sendLetter(form(full), {
    accessKey: "key-123",
    to: TO,
    fetchImpl: (async () => { throw new Error("offline"); }) as typeof fetch,
  });
  assert.equal(failed.status, "failed");
});
