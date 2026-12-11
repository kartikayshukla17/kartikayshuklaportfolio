import assert from "node:assert/strict";
import { test } from "node:test";
import { optOutFromSearch, pageview, routePattern, setAnalyticsOptOut, stripUtm } from "./analytics.ts";

test("stripUtm drops only utm params and keeps the rest", () => {
  assert.equal(stripUtm("https://s.dev/blog/a?utm_source=x&utm_medium=social&a=1#h"), "https://s.dev/blog/a?a=1#h");
  assert.equal(stripUtm("https://s.dev/blog/a?utm_source=copy"), "https://s.dev/blog/a");
  assert.equal(stripUtm("https://s.dev/blog/a?utm_source=copy#comments"), "https://s.dev/blog/a#comments");
  assert.equal(stripUtm("https://s.dev/blog/a?a=1"), null);
  assert.equal(stripUtm("https://s.dev/blog/a"), null);
});

test("notrack toggles", () => {
  assert.equal(optOutFromSearch("?notrack"), true);
  assert.equal(optOutFromSearch("?notrack=1"), true);
  assert.equal(optOutFromSearch("?notrack=off"), false);
  assert.equal(optOutFromSearch("?a=1"), null);
  assert.equal(optOutFromSearch(""), null);
});

test("first view keeps its utm and the outside referrer; the next uses the previous page", () => {
  assert.deepEqual(pageview("/blog/a?utm_source=x", null, "https://t.co/xyz", "https://s.dev"), {
    url: "/blog/a?utm_source=x",
    referrer: "https://t.co/xyz",
  });
  assert.deepEqual(pageview("/blog", "/blog/a", "https://t.co/xyz", "https://s.dev"), {
    url: "/blog",
    referrer: "https://s.dev/blog/a",
  });
});

test("a page view keeps only utm params: tokens and other query strings never reach Umami", () => {
  assert.deepEqual(pageview("/unsubscribe?token=abc.def", null, "", "https://s.dev"), { url: "/unsubscribe", referrer: "" });
  assert.deepEqual(pageview("/blog/a?utm_source=x&token=1", null, "", "https://s.dev"), {
    url: "/blog/a?utm_source=x",
    referrer: "",
  });
  assert.deepEqual(pageview("/blog", "/unsubscribe?token=abc", "", "https://s.dev"), {
    url: "/blog",
    referrer: "https://s.dev/unsubscribe",
  });
});

test("a referrer never carries a query string: a same-site page's token or a search", () => {
  assert.equal(pageview("/privacy", null, "https://s.dev/unsubscribe?token=abc.def", "https://s.dev").referrer, "https://s.dev/unsubscribe");
  assert.equal(pageview("/", null, "https://www.google.com/search?q=kartikay#x", "https://s.dev").referrer, "https://www.google.com/search");
  assert.equal(pageview("/", null, "https://t.co/xyz", "https://s.dev").referrer, "https://t.co/xyz");
});

test("opt-out writes and clears Umami's flag", () => {
  const store = new Map<string, string>();
  const storage = { setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
  setAnalyticsOptOut(true, storage);
  assert.equal(store.get("umami.disabled"), "1");
  setAnalyticsOptOut(false, storage);
  assert.equal(store.has("umami.disabled"), false);
});

test("opt-out survives blocked storage", () => {
  const throwing = {
    setItem() {
      throw new Error("blocked");
    },
    removeItem() {
      throw new Error("blocked");
    },
  };
  assert.doesNotThrow(() => setAnalyticsOptOut(true, throwing));
  assert.doesNotThrow(() => setAnalyticsOptOut(false, null));
});

test("tracking is a no-op without Umami", async () => {
  const { trackEvent, trackPageview, whenUmamiReady } = await import("../umami.ts");
  assert.doesNotThrow(() => trackEvent("share", { post: "a", network: "x" }));
  assert.doesNotThrow(() => trackPageview("/", ""));
  assert.equal(await whenUmamiReady(), false);
});

test("routePattern groups posts under one route", () => {
  assert.equal(routePattern("/blog/why-x", { slug: "why-x" }), "/blog/[slug]");
  assert.equal(routePattern("/blog", {}), "/blog");
  assert.equal(routePattern("/", {}), "/");
});

test("routePattern replaces whole segments only", () => {
  assert.equal(routePattern("/blog/blog", { slug: "blog" }), "/blog/[slug]");
  assert.equal(routePattern("/api/auth/sign-in/email", { "*": "sign-in/email" }), "/api/auth/[...rest]");
});
