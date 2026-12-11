import assert from "node:assert/strict";
import { test } from "node:test";
import { redactEmails } from "./sentryOptions.ts";

test("email addresses in exception messages and the event message are redacted", () => {
  const event = {
    message: "send to priya@example.com failed",
    exception: { values: [{ type: "Error", value: "Resend: invalid `to` field: a.b+c@mail.co.uk" }] },
  };
  const out = redactEmails(event);
  assert.equal(out.message, "send to [email] failed");
  assert.equal(out.exception?.values?.[0]?.value, "Resend: invalid `to` field: [email]");
});

test("events without emails pass through unchanged", () => {
  const event = { exception: { values: [{ type: "TypeError", value: "Failed to fetch" }] } };
  assert.deepEqual(redactEmails(event), event);
});
