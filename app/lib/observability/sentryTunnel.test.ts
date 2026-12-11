import assert from "node:assert/strict";
import { test } from "node:test";
import { sentryEnvelopeUrl } from "./sentryTunnel.ts";

const DSN = "https://abc123@o42.ingest.us.sentry.io/4507";
const envelope = (dsn: string) => `${JSON.stringify({ dsn, event_id: "e1" })}\n{"type":"event"}\n{}`;

test("our own DSN forwards to its project's envelope endpoint", () => {
  assert.equal(sentryEnvelopeUrl(envelope(DSN), DSN), "https://o42.ingest.us.sentry.io/api/4507/envelope/");
});

test("another DSN is refused", () => {
  assert.equal(sentryEnvelopeUrl(envelope("https://abc123@o99.ingest.us.sentry.io/4507"), DSN), null);
  assert.equal(sentryEnvelopeUrl(envelope("https://abc123@o42.ingest.us.sentry.io/9999"), DSN), null);
});

test("a malformed header or missing DSN is refused", () => {
  assert.equal(sentryEnvelopeUrl("not json\n{}", DSN), null);
  assert.equal(sentryEnvelopeUrl(`{"event_id":"e1"}\n{}`, DSN), null);
  assert.equal(sentryEnvelopeUrl(envelope(DSN), ""), null);
});
