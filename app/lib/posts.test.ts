import { test } from "node:test";
import assert from "node:assert/strict";
import { formatPostDate, latestPosts, readingTime, resolveAuthor, resolveProjects, sortByNewest } from "./posts.ts";

test("readingTime rounds up to whole minutes, minimum 1", () => {
  assert.equal(readingTime("word ".repeat(200), 200), 1);
  assert.equal(readingTime("word ".repeat(201), 200), 2);
  assert.equal(readingTime("word ".repeat(1000), 200), 5);
  assert.equal(readingTime("", 200), 1);
  assert.equal(readingTime("one word", 200), 1);
});

test("formatPostDate reads as DD Mmm YYYY, in natural case", () => {
  assert.equal(formatPostDate("2026-12-08"), "08 Dec 2026");
  assert.equal(formatPostDate("2026-01-01"), "01 Jan 2026");
});

const a = { slug: "a", date: "2026-01-01" };
const b = { slug: "b", date: "2026-12-08" };
const c = { slug: "c", date: "2026-06-15" };

test("sortByNewest orders by date, newest first", () => {
  assert.deepEqual(
    sortByNewest([a, b, c]).map((p) => p.slug),
    ["b", "c", "a"],
  );
});

test("sortByNewest doesn't mutate its input", () => {
  const posts = [a, b, c];
  sortByNewest(posts);
  assert.deepEqual(posts, [a, b, c]);
});

test("latestPosts takes the newest N", () => {
  assert.deepEqual(
    latestPosts([a, b, c], 2).map((p) => p.slug),
    ["b", "c"],
  );
});

test("latestPosts defaults to 3 and doesn't overrun a shorter list", () => {
  assert.deepEqual(latestPosts([a, b]).map((p) => p.slug), ["b", "a"]);
});

test("resolveProjects looks up known ids and keeps the given order", () => {
  const { projects, unknownIds } = resolveProjects(["busbar", "enquiry"]);
  assert.deepEqual(projects.map((p) => p.id), ["busbar", "enquiry"]);
  assert.deepEqual(unknownIds, []);
});

test("resolveProjects skips an unknown project id and reports it", () => {
  const { projects, unknownIds } = resolveProjects(["busbar", "not-a-real-project"]);
  assert.deepEqual(projects.map((p) => p.id), ["busbar"]);
  assert.deepEqual(unknownIds, ["not-a-real-project"]);
});

test("resolveProjects returns an empty list for a post with no projects", () => {
  assert.deepEqual(resolveProjects([]), { projects: [], unknownIds: [] });
});

test("resolveAuthor finds kartikay", () => {
  const { author, unknownId } = resolveAuthor("kartikay");
  assert.equal(author.name, "Kartikay Shukla");
  assert.equal(author.company, "Verchool Platforms");
  assert.equal(author.photo, "/assets/kartikay-avatar.webp");
  assert.equal(unknownId, undefined);
});

test("resolveAuthor falls back to kartikay on an unknown id and reports it", () => {
  const { author, unknownId } = resolveAuthor("nobody");
  assert.equal(author.id, "kartikay");
  assert.equal(unknownId, "nobody");
});
