/**
 * One-off: moves the MDX posts into the `posts` table.
 *
 *   DATABASE_URL=... npm run import:posts            dry run: prints what it would write
 *   DATABASE_URL=... npm run import:posts -- --write  applies it
 *
 * Published posts are read from app/posts/ (or --published-dir <dir>), which was deleted from the
 * working tree: restore it first with `git restore --source=efce950 -- app/posts` (the script says
 * so if the folder is missing). The draft is read from docs/drafts/ai-made-the-screen-cheap.mdx, which is untracked: from a checkout without it the script warns and imports only the published posts. A slug already in the table is skipped, so a second
 * run writes nothing. The logic is in app/lib/postImport.ts; this file only does the file and
 * database I/O.
 */
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { parse } from "yaml";
import { posts } from "../app/db/schema.ts";
import { blobStoreHost } from "../app/lib/auth.ts";
import { describeImport, missingDraftMessage, missingPublishedDirMessage, planImport, splitFrontmatter, type ImportFile } from "../app/lib/postImport.ts";

const args = process.argv.slice(2);
const write = args.includes("--write");
const dirFlag = args.indexOf("--published-dir");
const publishedDir = dirFlag >= 0 ? args[dirFlag + 1] : "app/posts";
const draftFiles = ["docs/drafts/ai-made-the-screen-cheap.mdx"];

function readFile(path: string, status: ImportFile["status"]): ImportFile {
  const { frontmatter, body } = splitFrontmatter(readFileSync(path, "utf8"));
  return { slug: basename(path, ".mdx"), status, frontmatter: parse(frontmatter) ?? {}, body };
}

function draftExists(path: string): boolean {
  if (existsSync(path)) return true;
  console.warn(missingDraftMessage(path));
  return false;
}

if (!existsSync(publishedDir)) throw new Error(missingPublishedDirMessage(publishedDir));

const files: ImportFile[] = [
  ...readdirSync(publishedDir)
    .filter((name) => name.endsWith(".mdx"))
    .sort()
    .map((name) => readFile(join(publishedDir, name), "published")),
  ...draftFiles.filter(draftExists).map((path) => readFile(path, "draft")),
];

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set.");
const db = drizzle(neon(url));

const existing = await db.select({ slug: posts.slug }).from(posts);
const plan = planImport(files, existing.map((row) => row.slug), { newId: () => crypto.randomUUID(), imageHost: blobStoreHost(process.env.BLOB_READ_WRITE_TOKEN) });

console.log(describeImport(plan));
if (!write) {
  console.log("Dry run: nothing written. Pass --write to apply.");
} else if (plan.toWrite.length > 0) {
  await db.insert(posts).values(plan.toWrite);
  console.log("Written.");
}
