import * as Sentry from "@sentry/react-router";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "~/db/client";
import { posts, type PostFields } from "~/db/schema";
import { DEFAULT_AUTHOR_ID, type Author } from "~/data/authors";
import type { Project } from "~/data/projects";
import { resolveAuthor, resolveProjects, type Post } from "./posts";
import { planAutosave, untitledSlug, type SlugProblem } from "./postState";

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

/** A draft's working copy, shaped like a published post so the same page can show it. `bodyMarkdown` is rendered by the caller. */
export function draftToPost(row: { slug: string; draft: PostFields }, today: string) {
  const { draft } = row;
  const { author, unknownId } = resolveAuthor(draft.authorId);
  const { projects, unknownIds } = resolveProjects(draft.projectIds);
  reportUnknownIds(row.slug, unknownId, unknownIds);
  return {
    slug: row.slug,
    title: draft.title,
    description: draft.description,
    date: draft.dateOverride ?? today,
    image: draft.coverUrl ?? undefined,
    author,
    projects,
  };
}

/** The working copy of a post with this slug, whatever its status. */
export async function getDraftBySlug(slug: string) {
  const [row] = await getDb()
    .select({ slug: posts.slug, draft: posts.draft })
    .from(posts)
    .where(eq(posts.slug, slug));
  return row ?? null;
}

export async function getPostForAdmin(id: string) {
  const [row] = await getDb()
    .select({
      id: posts.id,
      slug: posts.slug,
      status: posts.status,
      draft: posts.draft,
      draftVersion: posts.draftVersion,
      firstPublishedAt: posts.firstPublishedAt,
    })
    .from(posts)
    .where(eq(posts.id, id));
  return row ?? null;
}

export type AdminListRow = {
  id: string;
  slug: string;
  status: string;
  title: string;
  date: string | null;
  updatedAt: Date;
  hasChanges: boolean;
};

/** Every post for the admin list, most recently edited first. */
export async function listPostsForAdmin(): Promise<AdminListRow[]> {
  const rows = await getDb()
    .select({
      id: posts.id,
      slug: posts.slug,
      status: posts.status,
      draft: posts.draft,
      title: posts.title,
      description: posts.description,
      bodyMarkdown: posts.bodyMarkdown,
      authorId: posts.authorId,
      projectIds: posts.projectIds,
      date: posts.date,
      updatedAt: posts.updatedAt,
    })
    .from(posts)
    .orderBy(desc(posts.updatedAt));
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    status: r.status,
    title: r.draft.title || r.title || "Untitled",
    date: r.date,
    updatedAt: r.updatedAt,
    // Same fields publish copies; Task 3 moves this comparison into postState.ts.
    hasChanges:
      r.status === "published" &&
      (r.draft.title !== r.title ||
        r.draft.description !== r.description ||
        r.draft.body !== r.bodyMarkdown ||
        r.draft.slug !== r.slug ||
        r.draft.authorId !== r.authorId ||
        r.draft.projectIds.join(",") !== (r.projectIds ?? []).join(",")),
  }));
}

export async function createDraftPost(): Promise<string> {
  const id = crypto.randomUUID();
  const random = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
  const slug = untitledSlug(random);
  await getDb()
    .insert(posts)
    .values({
      id,
      slug,
      status: "draft",
      draft: {
        title: "",
        slug,
        description: "",
        body: "",
        coverUrl: null,
        coverAlt: "",
        authorId: DEFAULT_AUTHOR_ID,
        projectIds: [],
        dateOverride: null,
      },
    });
  return id;
}

/**
 * Autosave: the working copy always saves; the unique `slug` column moves only for a valid, free
 * slug. The write is conditional on the version the editor loaded, so two tabs can't both win.
 */
export async function autosavePost(
  id: string,
  fields: PostFields,
  sentVersion: number,
): Promise<{ kind: "not-found" } | { kind: "stale"; draftVersion: number; draft: PostFields } | { kind: "saved"; draftVersion: number; slugProblem: SlugProblem | null }> {
  const db = getDb();
  const current = await getPostForAdmin(id);
  if (!current) return { kind: "not-found" };
  const [owner] = await db.select({ id: posts.id }).from(posts).where(eq(posts.slug, fields.slug));
  const plan = planAutosave({ current, sentVersion, typedSlug: fields.slug, slugOwnerId: owner?.id ?? null });
  if (plan.kind === "stale") return { kind: "stale", draftVersion: current.draftVersion, draft: current.draft };

  const write = (withSlug: boolean) =>
    db
      .update(posts)
      .set({ draft: fields, draftVersion: plan.nextVersion, updatedAt: new Date(), ...(withSlug ? { slug: fields.slug } : {}) })
      .where(and(eq(posts.id, id), eq(posts.draftVersion, sentVersion)))
      .returning({ draftVersion: posts.draftVersion });

  let slugProblem = plan.slugProblem;
  let rows;
  try {
    rows = await write(plan.writeSlug);
  } catch (err) {
    // Someone took the slug between the check and the write: save everything else.
    if (!plan.writeSlug) throw err;
    rows = await write(false);
    slugProblem = "taken";
  }
  if (rows.length === 0) {
    const latest = await getPostForAdmin(id);
    return latest ? { kind: "stale", draftVersion: latest.draftVersion, draft: latest.draft } : { kind: "not-found" };
  }
  return { kind: "saved", draftVersion: rows[0].draftVersion, slugProblem };
}
