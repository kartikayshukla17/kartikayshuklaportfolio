import type { posts } from "../db/schema.ts";
import { DEFAULT_AUTHOR_ID } from "../data/authors.ts";
import { renderMarkdown } from "./markdown.ts";
import { isRealDate } from "./realDate.ts";
import { isValidSlug } from "./slug.ts";

/**
 * The pure core of scripts/import-mdx-posts.ts: given the parsed MDX files and the slugs already
 * in the database, which rows would be written. The script only reads files, parses the YAML,
 * and does the database reads and writes around this.
 */

export type ImportFile = {
  slug: string;
  /** Imported as live ("published") or as an unpublished working copy ("draft"). */
  status: "published" | "draft";
  /** The parsed YAML frontmatter. */
  frontmatter: Record<string, unknown>;
  /** Markdown after the frontmatter. */
  body: string;
};

export type ImportPlan = {
  toWrite: (typeof posts.$inferInsert)[];
  /** Slugs already in the database, left alone. */
  skipped: string[];
};

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

/** Splits a file into its leading `---` block (as YAML text) and the Markdown after it. */
export function splitFrontmatter(raw: string): { frontmatter: string; body: string } {
  const match = FRONTMATTER_RE.exec(raw);
  if (!match) throw new Error("No frontmatter: the file must start with a --- block.");
  return { frontmatter: match[1], body: raw.slice(match[0].length).replace(/^\s*\n/, "") };
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function toRow(file: ImportFile, newId: () => string, imageHost: string | null): typeof posts.$inferInsert {
  const { slug, frontmatter } = file;
  const title = text(frontmatter.title);
  if (!title) throw new Error(`Post "${slug}" is missing a title.`);
  const description = text(frontmatter.description);
  if (!description) throw new Error(`Post "${slug}" is missing a description.`);
  const date = text(frontmatter.date);
  if (!isRealDate(date)) throw new Error(`Post "${slug}" has a missing or invalid date: "${date}" (expected YYYY-MM-DD).`);

  const projectIds = text(frontmatter.projects)
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const authorId = text(frontmatter.author) || DEFAULT_AUTHOR_ID;

  const draft = {
    title,
    slug,
    description,
    body: file.body,
    coverUrl: null,
    coverAlt: "",
    authorId,
    projectIds,
    dateOverride: null,
  };
  const base = { id: newId(), slug, status: file.status, draft };
  if (file.status === "draft") return base;

  const { html, readingMinutes } = renderMarkdown(file.body, { imageHost });
  return {
    ...base,
    title,
    description,
    bodyMarkdown: file.body,
    bodyHtml: html,
    readingMinutes,
    authorId,
    projectIds,
    date,
    firstPublishedAt: new Date(`${date}T00:00:00Z`),
  };
}

export function planImport(
  files: readonly ImportFile[],
  existingSlugs: readonly string[],
  options: { newId: () => string; /** The Blob store host images may come from (blobStoreHost); none keeps no image src. */ imageHost?: string | null },
): ImportPlan {
  // The slug is the file name. An invalid one would make a post whose slug is locked once published and can never be republished, so stop before writing anything.
  for (const file of files) {
    if (!isValidSlug(file.slug)) {
      throw new Error(`"${file.slug}" is not a valid slug (lowercase letters, numbers and single hyphens, up to 80 characters). Rename the file.`);
    }
  }
  const existing = new Set(existingSlugs);
  const plan: ImportPlan = { toWrite: [], skipped: [] };
  for (const file of files) {
    if (existing.has(file.slug)) plan.skipped.push(file.slug);
    else plan.toWrite.push(toRow(file, options.newId, options.imageHost ?? null));
  }
  return plan;
}

/** The diff-style summary the script prints before (or instead of) writing. */
export function describeImport(plan: ImportPlan): string {
  const lines = [
    ...plan.toWrite.map((row) =>
      row.status === "published"
        ? `+ ${row.slug}  published  ${row.date}  ${row.readingMinutes} min`
        : `+ ${row.slug}  draft`,
    ),
    ...plan.skipped.map((slug) => `= ${slug}  already in the database, skipped`),
    `${plan.toWrite.length} to write, ${plan.skipped.length} skipped`,
  ];
  return lines.join("\n");
}

/** What the script says when the published MDX folder isn't there (the files were removed from the working tree). */
export function missingPublishedDirMessage(dir: string): string {
  return (
    `The folder "${dir}" doesn't exist: the MDX posts were removed from the working tree. ` +
    "Restore them with:\n  git restore --source=efce950 -- app/posts\n" +
    "then run the import again, and delete the folder afterwards (git rm -r app/posts)."
  );
}

/** What the script says when an optional draft file isn't there: the import goes on without it. */
export function missingDraftMessage(path: string): string {
  return `Warning: the draft "${path}" doesn't exist in this checkout (it is untracked), so it is not imported. The published posts are unaffected.`;
}
