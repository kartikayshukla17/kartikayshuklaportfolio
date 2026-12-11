import assert from "node:assert/strict";
import { test } from "node:test";
import { optOutFromSearch, pageview, setAnalyticsOptOut, stripUtm } from "./analytics.ts";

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
  const { trackEvent, trackPageview } = await import("../umami.ts");
  assert.doesNotThrow(() => trackEvent("share", { post: "a", network: "x" }));
  assert.doesNotThrow(() => trackPageview("/", ""));
});
