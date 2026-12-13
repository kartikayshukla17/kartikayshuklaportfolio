import { test } from "node:test";
import assert from "node:assert/strict";
import { describeImport, missingDraftMessage, missingPublishedDirMessage, planImport, splitFrontmatter, type ImportFile } from "./postImport.ts";

const published: ImportFile = {
  slug: "why-i-moved",
  status: "published",
  frontmatter: {
    title: "Why I moved",
    date: "2026-12-08",
    description: "Down the stack.",
    projects: "enquiry, busbar",
  },
  body: "I started *early*.\n\n## Next\n\nMore words.",
};

const draft: ImportFile = {
  slug: "screen-cheap",
  status: "draft",
  frontmatter: { title: "Screen cheap", date: "2026-12-11", description: "Cheap screens.", projects: "enquiry" },
  body: "A draft body.",
};

const options = { newId: () => "id-1" };

test("splitFrontmatter separates the leading --- block from the body", () => {
  const raw = "---\ntitle: Hello\ndate: 2026-12-08\n---\n\nBody text.\n";
  assert.deepEqual(splitFrontmatter(raw), { frontmatter: "title: Hello\ndate: 2026-12-08", body: "Body text.\n" });
});

test("splitFrontmatter rejects a file with no frontmatter", () => {
  assert.throws(() => splitFrontmatter("Just text."), /frontmatter/i);
});

test("a published file becomes a published row whose working copy equals its live copy", () => {
  const { toWrite } = planImport([published], [], options);
  assert.equal(toWrite.length, 1);
  const row = toWrite[0];
  assert.equal(row.slug, "why-i-moved");
  assert.equal(row.status, "published");
  assert.equal(row.title, "Why I moved");
  assert.equal(row.description, "Down the stack.");
  assert.equal(row.bodyMarkdown, published.body);
  assert.equal(row.bodyHtml, "<p>I started <em>early</em>.</p>\n<h2>Next</h2>\n<p>More words.</p>");
  assert.equal(row.readingMinutes, 1);
  assert.equal(row.authorId, "kartikay");
  assert.deepEqual(row.projectIds, ["enquiry", "busbar"]);
  assert.equal(row.date, "2026-12-08");
  assert.deepEqual(row.firstPublishedAt, new Date("2026-12-08T00:00:00Z"));
  assert.deepEqual(row.draft, {
    title: "Why I moved",
    slug: "why-i-moved",
    description: "Down the stack.",
    body: published.body,
    coverUrl: null,
    coverAlt: "",
    authorId: "kartikay",
    projectIds: ["enquiry", "busbar"],
    dateOverride: null,
  });
});

test("a draft file becomes a draft row with every live column empty", () => {
  const row = planImport([draft], [], options).toWrite[0];
  assert.equal(row.status, "draft");
  assert.equal(row.draft.title, "Screen cheap");
  assert.equal(row.draft.body, "A draft body.");
  for (const key of ["title", "description", "bodyMarkdown", "bodyHtml", "readingMinutes", "date", "firstPublishedAt"] as const) {
    assert.equal(row[key], undefined, key);
  }
});

test("a slug already in the database is skipped, so a second run writes nothing", () => {
  const plan = planImport([published, draft], ["why-i-moved", "screen-cheap"], options);
  assert.deepEqual(plan.toWrite, []);
  assert.deepEqual(plan.skipped, ["why-i-moved", "screen-cheap"]);
});

test("only the new slugs are written when some already exist", () => {
  const plan = planImport([published, draft], ["why-i-moved"], options);
  assert.deepEqual(plan.toWrite.map((r) => r.slug), ["screen-cheap"]);
  assert.deepEqual(plan.skipped, ["why-i-moved"]);
});

test("a file with a missing title or a bad date is refused, naming the slug", () => {
  const noTitle = { ...published, frontmatter: { ...published.frontmatter, title: "" } };
  assert.throws(() => planImport([noTitle], [], options), /why-i-moved.*title/i);
  const badDate = { ...published, frontmatter: { ...published.frontmatter, date: "Dec 8" } };
  assert.throws(() => planImport([badDate], [], options), /why-i-moved.*date/i);
});

test("describeImport lists what would be written and what is skipped", () => {
  const plan = planImport([published, draft], ["screen-cheap"], options);
  assert.equal(
    describeImport(plan),
    ["+ why-i-moved  published  2026-12-08  1 min", "= screen-cheap  already in the database, skipped", "1 to write, 1 skipped"].join("\n"),
  );
});

test("describeImport says so when there is nothing to do", () => {
  const plan = planImport([published], ["why-i-moved"], options);
  assert.equal(describeImport(plan), "= why-i-moved  already in the database, skipped\n0 to write, 1 skipped");
});

test("missingPublishedDirMessage names the folder and the exact command that restores it", () => {
  assert.equal(
    missingPublishedDirMessage("app/posts"),
    'The folder "app/posts" doesn\'t exist: the MDX posts were removed from the working tree. ' +
      "Restore them with:\n  git restore --source=efce950 -- app/posts\n" +
      "then run the import again, and delete the folder afterwards (git rm -r app/posts).",
  );
});

test("planImport refuses a file whose name is not a valid slug, before anything is planned", () => {
  for (const slug of ["Bad Name", "UPPER", "double--hyphen", "-lead", ""]) {
    assert.throws(() => planImport([published, { ...published, slug }], [], options), new RegExp(`slug`, "i"), slug);
  }
});

test("planImport refuses an invalid slug even when a row with that slug exists", () => {
  assert.throws(() => planImport([{ ...published, slug: "Bad Name" }], ["Bad Name"], options), /Bad Name/);
});

test("missingDraftMessage names the file and says the import goes on", () => {
  const message = missingDraftMessage("docs/drafts/x.mdx");
  assert.match(message, /docs\/drafts\/x\.mdx/);
  assert.match(message, /not imported/);
});
