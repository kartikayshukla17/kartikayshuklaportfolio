import { authorsById, DEFAULT_AUTHOR_ID, type Author } from "../data/authors.ts";
import { projectsById, type Project } from "../data/projects.ts";

export type PostFrontmatter = {
  title: string;
  date: string;
  description: string;
  image?: string;
  projects: string[];
  author: string;
};

export type Post = PostFrontmatter & {
  slug: string;
  readingMinutes: number;
};

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidDate(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const [, y, mo, d] = m;
  const date = new Date(`${y}-${mo}-${d}T00:00:00Z`);
  return (
    date.getUTCFullYear() === Number(y) &&
    date.getUTCMonth() + 1 === Number(mo) &&
    date.getUTCDate() === Number(d)
  );
}

/**
 * Validates a post's YAML frontmatter (parsed by remark-mdx-frontmatter, see vite.config.ts)
 * into its typed fields. Bad data throws, failing the build.
 */
export function toFrontmatter(fields: Record<string, unknown>, slug: string): PostFrontmatter {
  const title = typeof fields.title === "string" ? fields.title.trim() : "";
  if (!title) throw new Error(`Post "${slug}" is missing a title.`);

  const date = typeof fields.date === "string" ? fields.date.trim() : "";
  if (!date) throw new Error(`Post "${slug}" is missing a date.`);
  if (!isValidDate(date)) {
    throw new Error(`Post "${slug}" has an invalid date: "${date}" (expected YYYY-MM-DD).`);
  }

  const description = typeof fields.description === "string" ? fields.description.trim() : "";
  if (!description) throw new Error(`Post "${slug}" is missing a description.`);

  const image = typeof fields.image === "string" ? fields.image.trim() || undefined : undefined;
  const projects =
    typeof fields.projects === "string"
      ? fields.projects
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean)
      : [];

  const author = typeof fields.author === "string" ? fields.author.trim() || DEFAULT_AUTHOR_ID : DEFAULT_AUTHOR_ID;

  return { title, date, description, image, projects, author };
}

/** Minutes to read the body at a steady pace, rounded up, never below one minute. */
export function readingTime(body: string, wordsPerMinute = 200): number {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / wordsPerMinute));
}

/** Newest first. Dates are "YYYY-MM-DD", so plain string comparison already sorts correctly. */
export function sortByNewest<T extends { date: string }>(posts: readonly T[]): T[] {
  return [...posts].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** The N most recent posts, for the home page's preview of the full list at `/blog`. */
export function latestPosts<T extends { date: string }>(posts: readonly T[], count = 3): T[] {
  return sortByNewest(posts).slice(0, count);
}

/** Looks up a post's frontmatter project ids against the real list. Bad ids throw, failing the build. */
export function resolveProjects(ids: readonly string[], slug: string): Project[] {
  return ids.map((id) => {
    const project = projectsById[id as keyof typeof projectsById];
    if (!project) throw new Error(`Post "${slug}" references unknown project "${id}".`);
    return project;
  });
}

/** Looks up a post's frontmatter author id against the authors list. Bad ids throw, failing the build. */
export function resolveAuthor(id: string, slug: string): Author {
  const author = authorsById[id];
  if (!author) throw new Error(`Post "${slug}" names unknown author "${id}".`);
  return author;
}

/** "2026-12-08" → "08 Dec 2026", for post dates in lists and under a post's title. */
export function formatPostDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const formatted = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
  return formatted.replace(",", "");
}
