import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAutosaveBody } from "./autosaveBody.ts";

const fields = {
  title: "T",
  slug: "t",
  description: "d",
  body: "b",
  coverUrl: null,
  coverAlt: "",
  authorId: "kartikay",
  projectIds: ["cruxio"],
  dateOverride: null,
};

test("a well-formed body is returned as is", () => {
  assert.deepEqual(parseAutosaveBody({ fields, draftVersion: 2 }), { fields, draftVersion: 2 });
});

test("extra properties on fields are dropped", () => {
  const out = parseAutosaveBody({ fields: { ...fields, evil: 1 }, draftVersion: 0 });
  assert.deepEqual(out?.fields, fields);
});

test("anything malformed is refused", () => {
  assert.equal(parseAutosaveBody(null), null);
  assert.equal(parseAutosaveBody({ fields, draftVersion: "2" }), null);
  assert.equal(parseAutosaveBody({ fields, draftVersion: -1 }), null);
  assert.equal(parseAutosaveBody({ fields: { ...fields, title: 5 }, draftVersion: 1 }), null);
  assert.equal(parseAutosaveBody({ fields: { ...fields, projectIds: "cruxio" }, draftVersion: 1 }), null);
  assert.equal(parseAutosaveBody({ fields: { ...fields, dateOverride: "12/12/2026" }, draftVersion: 1 }), null);
  assert.equal(parseAutosaveBody({ fields: { ...fields, body: "x".repeat(300_001) }, draftVersion: 1 }), null);
});

test("a date override of YYYY-MM-DD is accepted", () => {
  assert.equal(parseAutosaveBody({ fields: { ...fields, dateOverride: "2026-12-08" }, draftVersion: 1 })?.fields.dateOverride, "2026-12-08");
});
