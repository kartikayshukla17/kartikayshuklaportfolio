import assert from "node:assert/strict";
import { test } from "node:test";
import { currentHeading } from "./currentHeading.ts";

// Heading tops in viewport pixels, in document order; the line is where reading happens.
const line = 400;

test("above the first heading, no section is current yet", () => {
  assert.equal(currentHeading([500, 900, 1400], line), -1);
});

test("the last heading to pass the line is the one being read", () => {
  assert.equal(currentHeading([-800, 120, 900], line), 1);
});

test("a heading sitting exactly on the line counts as reached", () => {
  assert.equal(currentHeading([-200, 400, 900], line), 1);
});

test("past every heading, the last one stays current", () => {
  assert.equal(currentHeading([-1400, -900, -100], line), 2);
});

test("a page with no headings has no section", () => {
  assert.equal(currentHeading([], line), -1);
});
