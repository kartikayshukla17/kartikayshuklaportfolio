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
