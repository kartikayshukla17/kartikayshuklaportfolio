import { test } from "node:test";
import assert from "node:assert/strict";
import { formatPostDate, latestPosts, readingTime, resolveAuthor, resolveProjects, sortByNewest, toFrontmatter } from "./posts.ts";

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

const fullFields = {
  title: "Why I moved down the stack",
  date: "2026-12-08",
  description: "Moving from the interface down to the infrastructure.",
};

test("toFrontmatter fails the build when the title is missing", () => {
  assert.throws(() => toFrontmatter({ ...fullFields, title: "" }, "why-i-moved"), /title/i);
});

test("toFrontmatter fails the build when the date is missing", () => {
  assert.throws(() => toFrontmatter({ ...fullFields, date: "" }, "why-i-moved"), /date/i);
});

test("toFrontmatter fails the build on a badly formatted date", () => {
  assert.throws(() => toFrontmatter({ ...fullFields, date: "Dec 8, 2026" }, "why-i-moved"), /date/i);
});

test("toFrontmatter fails the build on a date that doesn't exist", () => {
  assert.throws(() => toFrontmatter({ ...fullFields, date: "2026-02-30" }, "why-i-moved"), /date/i);
});

test("toFrontmatter fails the build when the description is missing", () => {
  assert.throws(() => toFrontmatter({ ...fullFields, description: "" }, "why-i-moved"), /description/i);
});

test("toFrontmatter defaults projects to an empty list and leaves image undefined", () => {
  const meta = toFrontmatter(fullFields, "why-i-moved");
  assert.deepEqual(meta.projects, []);
  assert.equal(meta.image, undefined);
});

test("toFrontmatter splits a comma list of project ids and trims them", () => {
  const meta = toFrontmatter({ ...fullFields, projects: "enquiry, busbar ,cruxio" }, "why-i-moved");
  assert.deepEqual(meta.projects, ["enquiry", "busbar", "cruxio"]);
});

test("toFrontmatter rejects non-string fields rather than crashing", () => {
  assert.throws(() => toFrontmatter({ ...fullFields, title: 42 }, "why-i-moved"), /title/i);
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

test("resolveProjects looks up known ids and keeps the frontmatter order", () => {
  const resolved = resolveProjects(["busbar", "enquiry"], "why-i-moved");
  assert.deepEqual(resolved.map((p) => p.id), ["busbar", "enquiry"]);
});

test("resolveProjects fails the build on an unknown project id", () => {
  assert.throws(() => resolveProjects(["not-a-real-project"], "why-i-moved"), /why-i-moved/);
});

test("resolveProjects returns an empty list for a post with no projects", () => {
  assert.deepEqual(resolveProjects([], "why-i-moved"), []);
});

test("toFrontmatter defaults author to kartikay", () => {
  assert.equal(toFrontmatter(fullFields, "x").author, "kartikay");
});

test("toFrontmatter keeps a given author", () => {
  assert.equal(toFrontmatter({ ...fullFields, author: " priya " }, "x").author, "priya");
});

test("resolveAuthor finds kartikay", () => {
  const author = resolveAuthor("kartikay", "x");
  assert.equal(author.name, "Kartikay Shukla");
  assert.equal(author.company, "Verchool Platforms");
  assert.equal(author.photo, "/assets/kartikay-avatar.webp");
});

test("resolveAuthor throws on an unknown id", () => {
  assert.throws(() => resolveAuthor("nobody", "x"), /Post "x" names unknown author "nobody"/);
});
