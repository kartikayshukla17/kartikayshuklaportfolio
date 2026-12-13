import { test } from "node:test";
import assert from "node:assert/strict";
import { isSameOrigin } from "./sameOrigin.ts";

const req = (origin: string | null) =>
  new Request("https://kartikay.dev/api/admin/posts/1", { method: "PUT", headers: origin === null ? {} : { Origin: origin } });

test("a request from the site's own origin passes", () => {
  assert.equal(isSameOrigin(req("https://kartikay.dev")), true);
});

test("a request with no Origin header passes (not a browser cross-site request)", () => {
  assert.equal(isSameOrigin(req(null)), true);
});

test("a foreign origin fails", () => {
  assert.equal(isSameOrigin(req("https://evil.example")), false);
});

test("a different port, scheme or subdomain fails", () => {
  assert.equal(isSameOrigin(req("https://kartikay.dev:8443")), false);
  assert.equal(isSameOrigin(req("http://kartikay.dev")), false);
  assert.equal(isSameOrigin(req("https://www.kartikay.dev")), false);
});

test("the opaque origin \"null\" fails", () => {
  assert.equal(isSameOrigin(req("null")), false);
});

test("an unparseable Origin fails", () => {
  assert.equal(isSameOrigin(req("not a url")), false);
});
