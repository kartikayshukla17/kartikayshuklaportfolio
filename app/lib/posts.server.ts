import * as Sentry from "@sentry/react-router";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "~/db/client";
import { posts } from "~/db/schema";
import type { Author } from "~/data/authors";
import type { Project } from "~/data/projects";
import { resolveAuthor, resolveProjects, type Post } from "./posts";

export type PublishedPost = Post & {
  author: Author;
  projects: Project[];
  bodyHtml: string;
};

type LiveRow = {
  slug: string;
  title: string | null;
  description: string | null;
  bodyHtml?: string | null;
  readingMinutes: number | null;
  coverUrl: string | null;
  authorId: string | null;
  projectIds: string[] | null;
  date: string | null;
};

/** Reports an author or project id that isn't in the lists: there's no build to fail, so the page falls back instead. */
function reportUnknownIds(slug: string, authorUnknown: string | undefined, unknownProjects: string[]) {
  if (authorUnknown) {
    Sentry.captureMessage(`Post "${slug}" names unknown author "${authorUnknown}"`, { level: "warning", tags: { area: "posts" } });
  }
  for (const id of unknownProjects) {
    Sentry.captureMessage(`Post "${slug}" references unknown project "${id}"`, { level: "warning", tags: { area: "posts" } });
  }
}

function toPost(row: LiveRow) {
  const { author, unknownId } = resolveAuthor(row.authorId ?? "");
  const { projects, unknownIds } = resolveProjects(row.projectIds ?? []);
  reportUnknownIds(row.slug, unknownId, unknownIds);
  return {
    slug: row.slug,
    title: row.title ?? "",
    description: row.description ?? "",
    date: row.date ?? "",
    readingMinutes: row.readingMinutes ?? 1,
    image: row.coverUrl ?? undefined,
    author,
    projects,
  };
}

const published = and(eq(posts.status, "published"), isNotNull(posts.title), isNotNull(posts.date));

/** The live copy of a published post, or null for a draft or an unknown slug. */
export async function getPublishedPost(slug: string): Promise<PublishedPost | null> {
  const [row] = await getDb()
    .select({
      slug: posts.slug,
      title: posts.title,
      description: posts.description,
      bodyHtml: posts.bodyHtml,
      readingMinutes: posts.readingMinutes,
      coverUrl: posts.coverUrl,
      authorId: posts.authorId,
      projectIds: posts.projectIds,
      date: posts.date,
    })
    .from(posts)
    .where(and(eq(posts.slug, slug), published));
  if (!row) return null;
  return { ...toPost(row), bodyHtml: row.bodyHtml ?? "" };
}

/** Every published post, newest first, without bodies: for the lists on `/` and `/blog`. */
export async function listPublishedPosts(): Promise<Post[]> {
  const rows = await getDb()
    .select({
      slug: posts.slug,
      title: posts.title,
      description: posts.description,
      readingMinutes: posts.readingMinutes,
      coverUrl: posts.coverUrl,
      authorId: posts.authorId,
      projectIds: posts.projectIds,
      date: posts.date,
    })
    .from(posts)
    .where(published)
    .orderBy(desc(posts.date));
  return rows.map((row) => {
    const { slug, title, description, date, readingMinutes, image } = toPost(row);
    return { slug, title, description, date, readingMinutes, image };
  });
}
