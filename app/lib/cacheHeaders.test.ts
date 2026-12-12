import { test } from "node:test";
import assert from "node:assert/strict";
import { cacheControl } from "./cacheHeaders.ts";

test("a published post is cached at the CDN for a minute, then served stale for a day", () => {
  assert.equal(cacheControl("published"), "public, max-age=0, s-maxage=60, stale-while-revalidate=86400");
});

test("a not-found post is never cached, so a post published a moment later isn't hidden", () => {
  assert.equal(cacheControl("not-found"), "no-store");
});

test("a draft shown to the admin is private and never stored", () => {
  assert.equal(cacheControl("draft-as-admin"), "private, no-store");
});

test("a page served degraded (its data source failed) is never cached, so the gap isn't kept", () => {
  assert.equal(cacheControl("degraded"), "no-store");
});
