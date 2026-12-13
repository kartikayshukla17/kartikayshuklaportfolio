import { test } from "node:test";
import assert from "node:assert/strict";
import { findOwnWrite, planAutosave, startsAsTouched, untitledSlug } from "./postState.ts";

const current = { id: "p1", draftVersion: 3, slug: "old-slug", firstPublishedAt: null };

test("a stale draftVersion is refused and nothing is written", () => {
  assert.deepEqual(planAutosave({ current, sentVersion: 2, typedSlug: "old-slug", slugOwnerId: "p1" }), { kind: "stale" });
  assert.deepEqual(planAutosave({ current, sentVersion: 4, typedSlug: "old-slug", slugOwnerId: "p1" }), { kind: "stale" });
});

test("a matching version saves, bumps the version, and moves the slug column to a free valid slug", () => {
  assert.deepEqual(planAutosave({ current, sentVersion: 3, typedSlug: "new-slug", slugOwnerId: null }), {
    kind: "save",
    nextVersion: 4,
    writeSlug: true,
    slugProblem: null,
  });
});

test("a slug used by another post still saves the working copy, but leaves the slug column and reports 'taken'", () => {
  assert.deepEqual(planAutosave({ current, sentVersion: 3, typedSlug: "claimed", slugOwnerId: "p2" }), {
    kind: "save",
    nextVersion: 4,
    writeSlug: false,
    slugProblem: "taken",
  });
});

test("an invalid slug still saves, leaves the slug column and reports 'invalid'", () => {
  assert.deepEqual(planAutosave({ current, sentVersion: 3, typedSlug: "Not Valid", slugOwnerId: null }), {
    kind: "save",
    nextVersion: 4,
    writeSlug: false,
    slugProblem: "invalid",
  });
  assert.deepEqual(planAutosave({ current, sentVersion: 3, typedSlug: "", slugOwnerId: null }).kind, "save");
});

test("the post's own slug is not 'taken'", () => {
  assert.deepEqual(planAutosave({ current, sentVersion: 3, typedSlug: "old-slug", slugOwnerId: "p1" }), {
    kind: "save",
    nextVersion: 4,
    writeSlug: false,
    slugProblem: null,
  });
});

test("once first published the slug column never moves, and the typed slug is reported only if it differs", () => {
  const published = { ...current, firstPublishedAt: new Date("2026-12-01") };
  const plan = planAutosave({ current: published, sentVersion: 3, typedSlug: "other", slugOwnerId: null });
  assert.deepEqual(plan, { kind: "save", nextVersion: 4, writeSlug: false, slugProblem: null });
});

test("untitledSlug builds the placeholder from four random characters", () => {
  assert.equal(untitledSlug("a1b2"), "untitled-a1b2");
});

test("startsAsTouched: a slug that differs from the title's and isn't the placeholder was typed by hand", () => {
  assert.equal(startsAsTouched("Hello World", "hello-world"), false);
  assert.equal(startsAsTouched("Hello World", "my-own"), true);
  assert.equal(startsAsTouched("", "untitled-a1b2"), false);
  assert.equal(startsAsTouched("Hello", "untitled-a1b2"), false);
});

const mine = {
  title: "T",
  slug: "t",
  description: "d",
  body: "hello",
  coverUrl: null,
  coverAlt: "",
  authorId: "kartikay",
  projectIds: ["a", "b"],
  dateOverride: null,
};

test("a 409 whose stored draft equals a failed attempt is my own write: adopt the server's version", () => {
  // The server's jsonb may list keys in another order; only the values matter.
  const stored = { dateOverride: null, projectIds: ["a", "b"], authorId: "kartikay", coverAlt: "", coverUrl: null, body: "hello", description: "d", slug: "t", title: "T" };
  assert.deepEqual(findOwnWrite([mine], stored), mine);
});

test("a 409 whose stored draft matches none of my attempts is a real conflict", () => {
  assert.equal(findOwnWrite([mine], { ...mine, body: "hello from my phone" }), null);
  assert.equal(findOwnWrite([mine], { ...mine, projectIds: ["a"] }), null);
  assert.equal(findOwnWrite([], mine), null);
});

test("with several attempts, the one the server stored is found", () => {
  const newer = { ...mine, body: "hello world" };
  assert.deepEqual(findOwnWrite([mine, newer], { ...mine }), mine);
  assert.deepEqual(findOwnWrite([mine, newer], { ...newer }), newer);
});

// ---- Task 3: publish, unpublish, delete ----
import { allowedActions, hasUnpublishedChanges } from "./postState.ts";

test("a draft can be published or deleted, nothing else", () => {
  assert.deepEqual(allowedActions("draft", false), ["publish", "delete"]);
});

test("a published post with no changes can only be unpublished (never deleted)", () => {
  assert.deepEqual(allowedActions("published", false), ["unpublish"]);
});

test("a published post with changes can publish changes, discard them, or unpublish", () => {
  assert.deepEqual(allowedActions("published", true), ["publishChanges", "discard", "unpublish"]);
});

const working = {
  title: "T",
  slug: "t",
  description: "D",
  body: "B",
  coverUrl: null as string | null,
  coverAlt: "",
  authorId: "kartikay",
  projectIds: ["cruxio"],
  dateOverride: null as string | null,
};
const live = {
  title: "T",
  slug: "t",
  description: "D",
  bodyMarkdown: "B",
  coverUrl: null as string | null,
  coverAlt: null as string | null,
  authorId: "kartikay",
  projectIds: ["cruxio"] as string[] | null,
  date: "2025-03-04" as string | null,
};

test("identical working and live copies have no unpublished changes (imported null date override and null cover alt included)", () => {
  assert.equal(hasUnpublishedChanges(working, live), false);
});

test("each field counts as a change on its own", () => {
  assert.equal(hasUnpublishedChanges({ ...working, title: "T2" }, live), true);
  assert.equal(hasUnpublishedChanges({ ...working, slug: "t2" }, live), true);
  assert.equal(hasUnpublishedChanges({ ...working, description: "D2" }, live), true);
  assert.equal(hasUnpublishedChanges({ ...working, body: "B2" }, live), true);
  assert.equal(hasUnpublishedChanges({ ...working, coverUrl: "https://x/y.jpg" }, live), true);
  assert.equal(hasUnpublishedChanges({ ...working, coverAlt: "alt" }, live), true);
  assert.equal(hasUnpublishedChanges({ ...working, authorId: "someone" }, live), true);
  assert.equal(hasUnpublishedChanges({ ...working, projectIds: [] }, live), true);
  assert.equal(hasUnpublishedChanges({ ...working, projectIds: ["cruxio", "other"] }, live), true);
});

test("a date override equal to the live date is no change; a different one is", () => {
  assert.equal(hasUnpublishedChanges({ ...working, dateOverride: "2025-03-04" }, live), false);
  assert.equal(hasUnpublishedChanges({ ...working, dateOverride: "2025-04-01" }, live), true);
});

test("a live copy with no projects column compares as an empty list", () => {
  assert.equal(hasUnpublishedChanges({ ...working, projectIds: [] }, { ...live, projectIds: null }), false);
});

import { isUniqueViolation, lockSlug, planPublish, sanitizeCover, validatePublish } from "./postState.ts";

const POST_ID = "0b9f6a52-4c1e-4f0e-9d0a-7f3c2d1e8a11";
const STORE = "abc123.public.blob.vercel-storage.com";
const COVER = `https://${STORE}/posts/${POST_ID}/cover-1200x630-aB3dE5gH7k.jpg`;
const ctx = { slugTaken: false, authorIds: ["kartikay"], projectIds: ["cruxio", "other"], cover: { postId: POST_ID, host: STORE as string | null } };
const IMG = (n: string) => `https://${STORE}/posts/${POST_ID}/${n}.webp`;
const good = {
  title: "A title",
  slug: "a-title",
  description: "A description",
  body: `Some text\n\n![a chart](${IMG("y")})`,
  coverUrl: null as string | null,
  coverAlt: "",
  authorId: "kartikay",
  projectIds: ["cruxio"],
  dateOverride: null as string | null,
};

test("a complete working copy has no publish problems", () => {
  assert.deepEqual(validatePublish(good, ctx), {});
});

test("every problem is listed at once, keyed by field", () => {
  const problems = validatePublish(
    {
      ...good,
      title: "  ",
      description: "",
      body: "",
      slug: "Not Valid",
      authorId: "nobody",
      projectIds: ["cruxio", "ghost"],
      coverUrl: COVER,
      coverAlt: " ",
      dateOverride: "2025-02-30",
    },
    ctx,
  );
  assert.deepEqual(Object.keys(problems).sort(), ["authorId", "body", "coverAlt", "dateOverride", "description", "projectIds", "slug", "title"]);
  assert.equal(problems.title?.length, 1);
  assert.equal(problems.projectIds?.[0], "Unknown project: ghost.");
});

test("a taken slug is a slug problem", () => {
  assert.deepEqual(validatePublish(good, { ...ctx, slugTaken: true }), { slug: ["Another post already uses this slug."] });
});

test("an image with no alt text is a body problem, found by parsing the Markdown, not by pattern", () => {
  const problems = validatePublish({ ...good, body: `![](${IMG("a")})\n\n![ ](${IMG("b")})\n\n![fine](${IMG("c")})\n\n\`![](not-an-image)\`` }, ctx);
  assert.deepEqual(problems, { body: ["Image 1 has no alt text.", "Image 2 has no alt text."] });
});

test("a reference-style image with no alt text is caught too", () => {
  assert.deepEqual(validatePublish({ ...good, body: `![][pic]\n\n[pic]: ${IMG("a")}` }, ctx), { body: ["Image 1 has no alt text."] });
});

test("a cover with alt text, or no cover, is fine", () => {
  assert.deepEqual(validatePublish({ ...good, coverUrl: COVER, coverAlt: "A cover" }, ctx), {});
  assert.deepEqual(validatePublish({ ...good, coverUrl: null, coverAlt: "" }, ctx), {});
});

test("a cover with no alt text is a coverAlt problem", () => {
  assert.deepEqual(validatePublish({ ...good, coverUrl: COVER, coverAlt: "  " }, ctx), { coverAlt: ["Describe the cover image."] });
});

test("a cover that isn't this post's own upload is a coverUrl problem", () => {
  const other = `https://${STORE}/posts/another/cover-1200x630-aB3dE5gH7k.jpg`;
  for (const url of [other, "https://x/c.jpg", COVER.replace(STORE, "evil.example.com")]) {
    assert.deepEqual(validatePublish({ ...good, coverUrl: url, coverAlt: "A cover" }, ctx), { coverUrl: ["The cover isn’t one uploaded for this post. Remove it and add it again."] }, url);
  }
  assert.equal(validatePublish({ ...good, coverUrl: COVER, coverAlt: "A cover" }, { ...ctx, cover: { postId: POST_ID, host: null } }).coverUrl?.length, 1);
});

test("publishing copies the cover and its alt text to the live copy", () => {
  const plan = planPublish({ ...draftRow, draft: { ...good, coverUrl: COVER, coverAlt: "A cover" } }, pctx);
  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.live.coverUrl, COVER);
  assert.equal(plan.live.coverAlt, "A cover");
});

test("autosave keeps a valid cover, and swaps a bad one for null with a coverProblem", () => {
  const fields = { ...good, coverUrl: COVER, coverAlt: "A cover" };
  assert.deepEqual(sanitizeCover(fields, POST_ID, STORE), { fields, coverProblem: false });
  assert.deepEqual(sanitizeCover({ ...fields, coverUrl: null }, POST_ID, STORE), { fields: { ...fields, coverUrl: null }, coverProblem: false });
  const bad = sanitizeCover({ ...fields, coverUrl: "https://evil.example.com/x.jpg" }, POST_ID, STORE);
  assert.deepEqual(bad, { fields: { ...fields, coverUrl: null }, coverProblem: true });
  assert.equal(sanitizeCover(fields, POST_ID, null).coverProblem, true);
});

test("a real date override is fine", () => {
  assert.deepEqual(validatePublish({ ...good, dateOverride: "2025-02-28" }, ctx), {});
});

const NOW = new Date("2026-12-12T10:00:00Z");
const pctx = { ...ctx, now: NOW, today: "2026-12-12" };
const draftRow = { slug: "a-title", firstPublishedAt: null, date: null, draft: good };

test("first publish sets firstPublishedAt to now and the date to today", () => {
  const plan = planPublish(draftRow, pctx);
  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.deepEqual(plan.live, { ...live2(good), slug: "a-title", date: "2026-12-12", firstPublishedAt: NOW });
});

function live2(f: typeof good) {
  return {
    title: f.title,
    description: f.description,
    bodyMarkdown: f.body,
    coverUrl: f.coverUrl,
    coverAlt: f.coverAlt,
    authorId: f.authorId,
    projectIds: f.projectIds,
  };
}

test("first publish uses the date override when there is one", () => {
  const plan = planPublish({ ...draftRow, draft: { ...good, dateOverride: "2025-01-02" } }, pctx);
  assert.equal(plan.ok && plan.live.date, "2025-01-02");
});

test("first publish takes the slug from the working copy", () => {
  const plan = planPublish({ ...draftRow, slug: "untitled-ab12", draft: { ...good, slug: "my-post" } }, pctx);
  assert.equal(plan.ok && plan.live.slug, "my-post");
});

test("later publish without an override keeps the date and firstPublishedAt", () => {
  const first = new Date("2025-03-04T09:00:00Z");
  const row = { slug: "a-title", firstPublishedAt: first, date: "2025-03-04", draft: { ...good, body: "changed" } };
  const plan = planPublish(row, pctx);
  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.live.date, "2025-03-04");
  assert.equal(plan.live.firstPublishedAt, first);
  assert.equal(plan.live.bodyMarkdown, "changed");
});

test("later publish with an override applies it, and firstPublishedAt stays", () => {
  const first = new Date("2025-03-04T09:00:00Z");
  const row = { slug: "a-title", firstPublishedAt: first, date: "2025-03-04", draft: { ...good, dateOverride: "2025-09-09" } };
  const plan = planPublish(row, pctx);
  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.live.date, "2025-09-09");
  assert.equal(plan.live.firstPublishedAt, first);
});

test("after publishing an override there are no unpublished changes", () => {
  const row = { slug: "a-title", firstPublishedAt: new Date("2025-03-04T09:00:00Z"), date: "2025-03-04", draft: { ...good, dateOverride: "2025-09-09" } };
  const plan = planPublish(row, pctx);
  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  const newLive = { ...plan.live, bodyMarkdown: plan.live.bodyMarkdown };
  assert.equal(hasUnpublishedChanges(row.draft, newLive), false);
});

test("republishing an unpublished post that was published before is a later publish", () => {
  const first = new Date("2025-03-04T09:00:00Z");
  const plan = planPublish({ slug: "a-title", firstPublishedAt: first, date: "2025-03-04", draft: good }, pctx);
  assert.equal(plan.ok && plan.live.date, "2025-03-04");
});

test("slug locked after first publish: publish ignores a different slug in the working copy", () => {
  const row = { slug: "a-title", firstPublishedAt: new Date("2025-03-04T09:00:00Z"), date: "2025-03-04", draft: { ...good, slug: "sneaky" } };
  const plan = planPublish(row, { ...pctx, slugTaken: true });
  assert.equal(plan.ok && plan.live.slug, "a-title");
});

test("a failed validation returns the problems and no values", () => {
  assert.deepEqual(planPublish({ ...draftRow, draft: { ...good, description: "" } }, pctx), {
    ok: false,
    problems: { description: ["Add a description."] },
  });
});

test("slug locked after first publish: autosave keeps draft.slug equal to the row's slug", () => {
  const fields = { ...good, slug: "sneaky" };
  assert.equal(lockSlug(fields, { slug: "a-title", firstPublishedAt: new Date("2025-03-04T09:00:00Z") }).slug, "a-title");
});

test("before first publish the typed slug is kept in the working copy", () => {
  assert.equal(lockSlug({ ...good, slug: "typed" }, { slug: "untitled-ab12", firstPublishedAt: null }).slug, "typed");
});

test("a Postgres unique violation is recognised, directly or wrapped", () => {
  assert.equal(isUniqueViolation({ code: "23505" }), true);
  assert.equal(isUniqueViolation({ message: "Failed query", cause: { code: "23505" } }), true);
  assert.equal(isUniqueViolation({ code: "22001" }), false);
  assert.equal(isUniqueViolation(null), false);
});

// ---- Task 4: discard changes ----
import { discardChanges } from "./postState.ts";

test("discarding rebuilds the working copy from the live copy, so nothing is left to publish", () => {
  const edited = { ...working, title: "Typo'd", body: "Other", projectIds: [] };
  const rebuilt = discardChanges(live);
  assert.equal(hasUnpublishedChanges(edited, live), true);
  assert.deepEqual(rebuilt, working);
  assert.equal(hasUnpublishedChanges(rebuilt, live), false);
});

test("discard fills the editor's string fields from null live columns and drops the date override", () => {
  const sparse = { ...live, description: null, bodyMarkdown: null, coverAlt: null, projectIds: null };
  const rebuilt = discardChanges(sparse);
  assert.equal(rebuilt.description, "");
  assert.equal(rebuilt.body, "");
  assert.equal(rebuilt.coverAlt, "");
  assert.deepEqual(rebuilt.projectIds, []);
  assert.equal(rebuilt.dateOverride, null);
});

test("discard keeps the live slug and copies the cover", () => {
  const rebuilt = discardChanges({ ...live, slug: "live-slug", coverUrl: "https://x/y.jpg", coverAlt: "A cover" });
  assert.equal(rebuilt.slug, "live-slug");
  assert.equal(rebuilt.coverUrl, "https://x/y.jpg");
  assert.equal(rebuilt.coverAlt, "A cover");
});

test("discard returns its own project list, not the live array", () => {
  const ids = ["cruxio"];
  const rebuilt = discardChanges({ ...live, projectIds: ids });
  rebuilt.projectIds.push("x");
  assert.deepEqual(ids, ["cruxio"]);
});

test("validatePublish refuses a body with an unfinished upload placeholder", () => {
  const body = "Intro\n\n![Uploading image…](#upload-a1b2c3d4)\n\nOutro";
  assert.deepEqual(validatePublish({ ...good, body }, ctx), {
    body: ["A picture didn’t finish uploading. Remove its “Uploading image…” placeholder or add the picture again."],
  });
});

test("validatePublish reports each unfinished placeholder once and still names a missing alt", () => {
  const body = `![Uploading image…](#upload-a1)\n\n![](${IMG("a")})`;
  assert.deepEqual(validatePublish({ ...good, body }, ctx), {
    body: [
      "Image 2 has no alt text.",
      "A picture didn’t finish uploading. Remove its “Uploading image…” placeholder or add the picture again.",
    ],
  });
});

test("validatePublish accepts a real image with alt text and a caption", () => {
  const body = `![A cat](https://${STORE}/posts/p/10x10-abcdefgh.webp "Mochi")`;
  assert.deepEqual(validatePublish({ ...good, body }, ctx), {});
});

test("validatePublish refuses an image that isn't on the Blob host", () => {
  const body = "![A cat](https://evil.example/cat.webp)\n\n![ok](" + IMG("ok") + ")\n\n![http](http://" + STORE + "/a.webp)";
  assert.deepEqual(validatePublish({ ...good, body }, ctx), {
    body: ["Image 1 isn’t one uploaded here. Remove it or upload it again.", "Image 3 isn’t one uploaded here. Remove it or upload it again."],
  });
});

test("validatePublish accepts an image on the Blob host", () => {
  assert.deepEqual(validatePublish({ ...good, body: `![ok](${IMG("ok")})` }, ctx), {});
});

test("validatePublish refuses any image when no Blob host is configured, reference-style too", () => {
  const nohost = { ...ctx, cover: { postId: POST_ID, host: null } };
  assert.deepEqual(validatePublish({ ...good, body: `![ok](${IMG("ok")})` }, nohost), { body: ["Image 1 isn’t one uploaded here. Remove it or upload it again."] });
  assert.deepEqual(validatePublish({ ...good, body: `![ok][p]\n\n[p]: ${IMG("ok")}` }, nohost), { body: ["Image 1 isn’t one uploaded here. Remove it or upload it again."] });
});

import { draftViewDate } from "./postState.ts";

test("the admin's draft view shows the override, else the live date a published-then-unpublished post kept, else today", () => {
  assert.equal(draftViewDate("2026-01-05", "2025-03-01", "2026-12-12"), "2026-01-05");
  assert.equal(draftViewDate(null, "2025-03-01", "2026-12-12"), "2025-03-01");
  assert.equal(draftViewDate(null, null, "2026-12-12"), "2026-12-12");
});
