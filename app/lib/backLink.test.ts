import assert from "node:assert/strict";
import { test } from "node:test";
import { sameSiteReferrer } from "./backLink.ts";

const here = "https://kartikay.dev/account";

test("a post on this site that linked here is where Back goes", () => {
  assert.equal(sameSiteReferrer("https://kartikay.dev/blog/hello#comments", here), "/blog/hello#comments");
});

test("keeps the query string", () => {
  assert.equal(sameSiteReferrer("https://kartikay.dev/blog?page=2", here), "/blog?page=2");
});

test("no referrer (typed address, bookmark, email app) has nowhere to go back to", () => {
  assert.equal(sameSiteReferrer("", here), null);
});

test("another site is not this site's back", () => {
  assert.equal(sameSiteReferrer("https://mail.google.com/mail/u/0/", here), null);
});

test("a reload of the same page is not a back", () => {
  assert.equal(sameSiteReferrer("https://kartikay.dev/account", here), null);
});

test("an unparseable referrer is ignored", () => {
  assert.equal(sameSiteReferrer("not a url", here), null);
});
