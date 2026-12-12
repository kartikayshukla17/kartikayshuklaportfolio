import * as Sentry from "@sentry/react-router";
import { and, count, desc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { getDb } from "~/db/client";
import { comments, likes, postEmailSends, posts, type PostFields } from "~/db/schema";
import { authors, DEFAULT_AUTHOR_ID, type Author } from "~/data/authors";
import { projects as allProjects, type Project } from "~/data/projects";
import { blobStoreHost } from "./auth";
import { renderMarkdown } from "./markdown";
import { resolveAuthor, resolveProjects, type Post } from "./posts";
import {
  discardChanges,
  hasUnpublishedChanges,
  draftViewDate,
  isUniqueViolation,
  lockSlug,
  planAutosave,
  sanitizeCover,
  planPublish,
  untitledSlug,
  type PublishProblems,
  type SlugProblem,
} from "./postState";

export type PublishedPost = Post & {
  imageAlt?: string;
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
  coverAlt?: string | null;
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
    imageAlt: row.coverUrl ? (row.coverAlt ?? "") : undefined,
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
      coverAlt: posts.coverAlt,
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
export function draftToPost(row: { slug: string; date: string | null; draft: PostFields }, today: string) {
  const { draft } = row;
  const { author, unknownId } = resolveAuthor(draft.authorId);
  const { projects, unknownIds } = resolveProjects(draft.projectIds);
  reportUnknownIds(row.slug, unknownId, unknownIds);
  return {
    slug: row.slug,
    title: draft.title,
    description: draft.description,
    date: draftViewDate(draft.dateOverride, row.date, today),
    image: draft.coverUrl ?? undefined,
    imageAlt: draft.coverUrl ? draft.coverAlt : undefined,
    author,
    projects,
  };
}

/** The working copy of a post with this slug, whatever its status. */
export async function getDraftBySlug(slug: string) {
  const [row] = await getDb()
    .select({ slug: posts.slug, date: posts.date, draft: posts.draft })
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
      date: posts.date,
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
      coverUrl: posts.coverUrl,
      coverAlt: posts.coverAlt,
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
    hasChanges: r.status === "published" && hasUnpublishedChanges(r.draft, r),
  }));
}

export async function createDraftPost(): Promise<string> {
  const id = crypto.randomUUID();
  // Four random characters can collide with another untitled post: try a new suffix (almost always once).
  for (let attempt = 0; ; attempt++) {
    const random = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
    const slug = untitledSlug(random);
    try {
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
    } catch (err) {
      if (!isUniqueViolation(err) || attempt >= 4) throw err;
    }
  }
}

/**
 * Autosave: the working copy always saves; the unique `slug` column moves only for a valid, free
 * slug. The write is conditional on the version the editor loaded, so two tabs can't both win.
 */
export async function autosavePost(
  id: string,
  typedFields: PostFields,
  sentVersion: number,
): Promise<{ kind: "not-found" } | { kind: "stale"; draftVersion: number; draft: PostFields } | { kind: "saved"; draftVersion: number; slugProblem: SlugProblem | null; coverProblem: boolean }> {
  const db = getDb();
  const current = await getPostForAdmin(id);
  if (!current) return { kind: "not-found" };
  // Once first published the slug is the row's, whatever the request carries.
  const slugLocked = lockSlug(typedFields, current);
  // Only null or this post's own cover upload is stored; anything else is dropped without losing the rest of the save.
  const { fields, coverProblem } = sanitizeCover(slugLocked, id, blobStoreHost(process.env.BLOB_READ_WRITE_TOKEN));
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
    if (!plan.writeSlug || !isUniqueViolation(err)) throw err;
    rows = await write(false);
    slugProblem = "taken";
  }
  if (rows.length === 0) {
    const latest = await getPostForAdmin(id);
    return latest ? { kind: "stale", draftVersion: latest.draftVersion, draft: latest.draft } : { kind: "not-found" };
  }
  return { kind: "saved", draftVersion: rows[0].draftVersion, slugProblem, coverProblem };
}

/** Likes and comments that go with a post when it's deleted. */
export async function getEngagementCounts(slug: string): Promise<{ likes: number; comments: number }> {
  const db = getDb();
  const [[l], [c]] = await Promise.all([
    db.select({ n: count() }).from(likes).where(eq(likes.slug, slug)),
    db.select({ n: count() }).from(comments).where(eq(comments.slug, slug)),
  ]);
  return { likes: l.n, comments: c.n };
}

export type PublishResult =
  | { kind: "not-found" }
  | { kind: "not-allowed"; reason: string }
  | { kind: "invalid"; problems: PublishProblems }
  | { kind: "stale" }
  | { kind: "published"; slug: string; date: string };

/**
 * Publish a draft, or publish changes to a published post: validate, render, and write the live
 * copy and `status: "published"` in one UPDATE. Conditional on the working copy not having been
 * edited since it was read, so a save landing mid-publish isn't half-published.
 */
export async function publishPost(id: string, now: Date): Promise<PublishResult> {
  const db = getDb();
  const [row] = await db.select().from(posts).where(eq(posts.id, id));
  if (!row) return { kind: "not-found" };
  if (row.status === "published" && !hasUnpublishedChanges(row.draft, row)) {
    return { kind: "not-allowed", reason: "There are no changes to publish." };
  }
  const [owner] = await db.select({ id: posts.id }).from(posts).where(eq(posts.slug, row.draft.slug));
  const plan = planPublish(row, {
    now,
    today: now.toISOString().slice(0, 10),
    slugTaken: !!owner && owner.id !== id,
    authorIds: authors.map((a) => a.id),
    projectIds: allProjects.map((p) => p.id),
    cover: { postId: id, host: blobStoreHost(process.env.BLOB_READ_WRITE_TOKEN) },
  });
  if (!plan.ok) return { kind: "invalid", problems: plan.problems };

  const { html, readingMinutes } = renderMarkdown(plan.live.bodyMarkdown, { imageHost: blobStoreHost(process.env.BLOB_READ_WRITE_TOKEN) });
  try {
    const written = await db
      .update(posts)
      .set({ ...plan.live, bodyHtml: html, readingMinutes, status: "published", updatedAt: now })
      .where(and(eq(posts.id, id), eq(posts.draftVersion, row.draftVersion)))
      .returning({ id: posts.id });
    if (written.length === 0) return { kind: "stale" };
  } catch (err) {
    // Someone took the slug between the check and the write.
    if (isUniqueViolation(err)) return { kind: "invalid", problems: { slug: ["Another post already uses this slug."] } };
    throw err;
  }
  return { kind: "published", slug: plan.live.slug, date: plan.live.date };
}

/** Published → draft. The live copy stays, unserved. */
export async function unpublishPost(id: string): Promise<"ok" | "not-found" | "not-published"> {
  const rows = await getDb()
    .update(posts)
    .set({ status: "draft", updatedAt: new Date() })
    .where(and(eq(posts.id, id), eq(posts.status, "published")))
    .returning({ id: posts.id });
  if (rows.length > 0) return "ok";
  return (await getPostForAdmin(id)) ? "not-published" : "not-found";
}

/**
 * Delete a draft with its likes, comments and email sends (otherwise a later post reusing the slug
 * would inherit them). One `db.batch`: Neon's HTTP driver has no interactive transactions, but a
 * batch runs as a single atomic transaction. Each statement is gated on the post still being a
 * draft, so a publish landing between the check and the batch deletes nothing.
 */
export async function deleteDraftPost(id: string): Promise<"ok" | "not-found" | "published"> {
  const db = getDb();
  const post = await getPostForAdmin(id);
  if (!post) return "not-found";
  if (post.status !== "draft") return "published";
  const draftSlug = db.select({ slug: posts.slug }).from(posts).where(and(eq(posts.id, id), ne(posts.status, "published")));
  await db.batch([
    db.delete(likes).where(inArray(likes.slug, draftSlug)),
    db.delete(comments).where(inArray(comments.slug, draftSlug)),
    db.delete(postEmailSends).where(inArray(postEmailSends.slug, draftSlug)),
    db.delete(posts).where(and(eq(posts.id, id), ne(posts.status, "published"))),
  ]);
  return "ok";
}

export type DiscardResult =
  | { kind: "not-found" }
  | { kind: "not-allowed"; reason: string }
  | { kind: "stale" }
  | { kind: "discarded"; draft: PostFields; draftVersion: number };

/**
 * Discard changes: reset the working copy to the live copy and bump `draftVersion` (so an editor
 * with older text can't save it back). Only for a published post that differs from live. The write
 * is conditional on the version read, so a save landing meanwhile isn't silently thrown away.
 */
export async function discardPostChanges(id: string): Promise<DiscardResult> {
  const db = getDb();
  const [row] = await db.select().from(posts).where(eq(posts.id, id));
  if (!row) return { kind: "not-found" };
  if (row.status !== "published") return { kind: "not-allowed", reason: "This post isn't published." };
  if (!hasUnpublishedChanges(row.draft, row)) return { kind: "not-allowed", reason: "There are no changes to discard." };
  const draft = discardChanges(row);
  const written = await db
    .update(posts)
    .set({ draft, draftVersion: row.draftVersion + 1, updatedAt: new Date() })
    .where(and(eq(posts.id, id), eq(posts.draftVersion, row.draftVersion), eq(posts.status, "published")))
    .returning({ draftVersion: posts.draftVersion });
  if (written.length === 0) return { kind: "stale" };
  return { kind: "discarded", draft, draftVersion: written[0].draftVersion };
}

/** The id of the post with this slug, whatever its status. */
export async function getPostIdBySlug(slug: string): Promise<string | null> {
  const [row] = await getDb().select({ id: posts.id }).from(posts).where(eq(posts.slug, slug));
  return row?.id ?? null;
}

/** What the editor needs to know about the live copy, to tell when the working copy differs. */
export async function getLiveCopy(id: string) {
  const [row] = await getDb()
    .select({
      title: posts.title,
      slug: posts.slug,
      description: posts.description,
      bodyMarkdown: posts.bodyMarkdown,
      coverUrl: posts.coverUrl,
      coverAlt: posts.coverAlt,
      authorId: posts.authorId,
      projectIds: posts.projectIds,
      date: posts.date,
    })
    .from(posts)
    .where(eq(posts.id, id));
  return row ?? null;
}
