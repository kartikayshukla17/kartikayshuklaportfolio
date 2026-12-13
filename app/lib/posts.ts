import { authorsById, DEFAULT_AUTHOR_ID, type Author } from "../data/authors.ts";
import { projectsById, type Project } from "../data/projects.ts";

export type Post = {
  slug: string;
  title: string;
  /** "YYYY-MM-DD", the date readers see. */
  date: string;
  description: string;
  /** Absolute URL of the cover image, for share cards. */
  image?: string;
  readingMinutes: number;
};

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

/**
 * Looks up a post's project ids against the real list. Unknown ids are skipped and handed back so
 * the caller can report them: there's no build to fail any more, and a bad id shouldn't take the page down.
 */
export function resolveProjects(ids: readonly string[]): { projects: Project[]; unknownIds: string[] } {
  const projects: Project[] = [];
  const unknownIds: string[] = [];
  for (const id of ids) {
    const project = projectsById[id as keyof typeof projectsById];
    if (project) projects.push(project);
    else unknownIds.push(id);
  }
  return { projects, unknownIds };
}

/** Looks up a post's author id. An unknown id falls back to the default author and is handed back for reporting. */
export function resolveAuthor(id: string): { author: Author; unknownId?: string } {
  const author = authorsById[id];
  if (author) return { author };
  return { author: authorsById[DEFAULT_AUTHOR_ID], unknownId: id };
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
