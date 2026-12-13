import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { isRealDate } from "./realDate.ts";
import { isValidSlug, slugify } from "./slug.ts";
import { isOnHost, isOwnCoverUrl, isUploadMarkerUrl } from "./uploads.ts";

export type SlugProblem = "invalid" | "taken";

export type AutosavePlan =
  | { kind: "stale" }
  | { kind: "save"; nextVersion: number; writeSlug: boolean; slugProblem: SlugProblem | null };

/**
 * What an autosave does. The working copy always saves (including the slug exactly as typed), so a
 * slug problem never stops the body from saving; the unique `slug` column moves only when the typed
 * slug is valid and nobody else holds it. A stale version saves nothing.
 *
 * `slugOwnerId` is the id of the post that currently holds `typedSlug`, or null if it's free.
 */
export function planAutosave(input: {
  current: { id: string; draftVersion: number; slug: string; firstPublishedAt: Date | null };
  sentVersion: number;
  typedSlug: string;
  slugOwnerId: string | null;
}): AutosavePlan {
  const { current, sentVersion, typedSlug, slugOwnerId } = input;
  if (sentVersion !== current.draftVersion) return { kind: "stale" };
  const nextVersion = current.draftVersion + 1;
  // Once first published the slug is locked; the editor shows it read-only.
  if (current.firstPublishedAt) return { kind: "save", nextVersion, writeSlug: false, slugProblem: null };
  if (!isValidSlug(typedSlug)) return { kind: "save", nextVersion, writeSlug: false, slugProblem: "invalid" };
  if (slugOwnerId !== null && slugOwnerId !== current.id) {
    return { kind: "save", nextVersion, writeSlug: false, slugProblem: "taken" };
  }
  return { kind: "save", nextVersion, writeSlug: typedSlug !== current.slug, slugProblem: null };
}

const PLACEHOLDER = /^untitled-[a-z0-9]{4}$/;

/** The slug of a new post, until it's given a title. */
export function untitledSlug(random: string): string {
  return `untitled-${random}`;
}

/** On load: was the slug typed by hand (so it stops following the title)? */
export function startsAsTouched(title: string, slug: string): boolean {
  return slug !== slugify(title) && !PLACEHOLDER.test(slug);
}

type Fields = {
  title: string;
  slug: string;
  description: string;
  body: string;
  coverUrl: string | null;
  coverAlt: string;
  authorId: string;
  projectIds: string[];
  dateOverride: string | null;
};

const sameFields = (a: Fields, b: Fields) =>
  a.title === b.title &&
  a.slug === b.slug &&
  a.description === b.description &&
  a.body === b.body &&
  a.coverUrl === b.coverUrl &&
  a.coverAlt === b.coverAlt &&
  a.authorId === b.authorId &&
  a.dateOverride === b.dateOverride &&
  a.projectIds.length === b.projectIds.length &&
  a.projectIds.every((id, i) => id === b.projectIds[i]);

/**
 * After a 409: was the stored working copy written by this very editor? A save can commit while its
 * response is lost (network error, a hidden tab), and the retry then carries a stale version. If the
 * stored copy equals one of the attempts whose outcome we never saw, it's ours: return that attempt
 * so the editor can adopt the server's version. Null means someone else wrote it.
 */
export function findOwnWrite<T extends Fields>(attempts: readonly T[], stored: Fields): T | null {
  return attempts.find((a) => sameFields(a, stored)) ?? null;
}

export type PostStatus = "draft" | "published";
export type PostAction = "publish" | "publishChanges" | "discard" | "unpublish" | "delete";

/** What the editor offers, by state. Delete is for drafts only: a published post is unpublished first. */
export function allowedActions(status: PostStatus, hasChanges: boolean): PostAction[] {
  if (status === "draft") return ["publish", "delete"];
  return hasChanges ? ["publishChanges", "discard", "unpublish"] : ["unpublish"];
}

/** The live columns of a post, as stored (all null before the first publish). */
export type LiveCopy = {
  title: string | null;
  slug: string;
  description: string | null;
  bodyMarkdown: string | null;
  coverUrl: string | null;
  coverAlt: string | null;
  authorId: string | null;
  projectIds: string[] | null;
  date: string | null;
};

/**
 * Does the working copy differ from what readers get? Field by field. A null date override means
 * "the publish date", so it never counts (imported posts have one); a set override is a change only
 * when it isn't the live date. A live copy that was never written always differs.
 */
export function hasUnpublishedChanges(working: Fields, live: LiveCopy): boolean {
  if (live.title === null) return true;
  const liveProjects = live.projectIds ?? [];
  return !(
    working.title === live.title &&
    working.slug === live.slug &&
    working.description === (live.description ?? "") &&
    working.body === (live.bodyMarkdown ?? "") &&
    working.coverUrl === live.coverUrl &&
    working.coverAlt === (live.coverAlt ?? "") &&
    working.authorId === live.authorId &&
    working.projectIds.length === liveProjects.length &&
    working.projectIds.every((id, i) => id === liveProjects[i]) &&
    (working.dateOverride === null || working.dateOverride === live.date)
  );
}

/**
 * Discard changes: the working copy rebuilt from the live columns. The date override is null (the
 * live date stays), because live alone can't say whether the date was an explicit override.
 * Only meaningful for a post that has been published (live columns set).
 */
export function discardChanges(live: LiveCopy): Fields {
  return {
    title: live.title ?? "",
    slug: live.slug,
    description: live.description ?? "",
    body: live.bodyMarkdown ?? "",
    coverUrl: live.coverUrl,
    coverAlt: live.coverAlt ?? "",
    authorId: live.authorId ?? "",
    projectIds: [...(live.projectIds ?? [])],
    dateOverride: null,
  };
}

/** What makes a cover URL this post's own: the post and the Blob store host (null: none is configured). */
export type CoverCheck = { postId: string; host: string | null };

/**
 * Autosave's guard on `coverUrl`: only null or this post's own cover upload is stored. Anything
 * else becomes null with `coverProblem` set, so the rest of the save still goes through.
 */
export function sanitizeCover<T extends { coverUrl: string | null }>(
  fields: T,
  postId: string,
  host: string | null,
): { fields: T; coverProblem: boolean } {
  if (fields.coverUrl === null || isOwnCoverUrl(fields.coverUrl, postId, host)) return { fields, coverProblem: false };
  return { fields: { ...fields, coverUrl: null }, coverProblem: true };
}

export type PublishProblems = Partial<Record<keyof Fields, string[]>>;

/** What's wrong with the body's images, by parsing the Markdown (so code samples that look like images don't count). */
function imageProblems(markdown: string, host: string | null): { missingAlt: number[]; offHost: number[]; unfinishedUpload: boolean } {
  const tree = unified().use(remarkParse).parse(markdown);
  const definitions = new Map<string, string>();
  visit(tree, "definition", (node) => {
    if (!definitions.has(node.identifier)) definitions.set(node.identifier, node.url);
  });
  const missingAlt: number[] = [];
  const offHost: number[] = [];
  let unfinishedUpload = false;
  let n = 0;
  visit(tree, (node) => {
    if (node.type !== "image" && node.type !== "imageReference") return;
    n += 1;
    if (!node.alt?.trim()) missingAlt.push(n);
    const url = node.type === "image" ? node.url : definitions.get(node.identifier);
    if (url !== undefined && isUploadMarkerUrl(url)) unfinishedUpload = true;
    // A reference with no definition renders as text, not a picture.
    else if (url !== undefined && !isOnHost(url, host)) offHost.push(n);
  });
  return { missingAlt, offHost, unfinishedUpload };
}

/**
 * Everything wrong with a working copy that would stop it being published, all at once, keyed by
 * the field it belongs to. Empty means publishable.
 */
export function validatePublish(
  fields: Fields,
  ctx: { slugTaken: boolean; authorIds: readonly string[]; projectIds: readonly string[]; cover: CoverCheck },
): PublishProblems {
  const problems: PublishProblems = {};
  const add = (field: keyof Fields, message: string) => (problems[field] ??= []).push(message);
  if (!fields.title.trim()) add("title", "Add a title.");
  if (!fields.description.trim()) add("description", "Add a description.");
  if (!fields.body.trim()) add("body", "Write something in the body.");
  else {
    const { missingAlt, offHost, unfinishedUpload } = imageProblems(fields.body, ctx.cover.host);
    for (const n of missingAlt) add("body", `Image ${n} has no alt text.`);
    for (const n of offHost) add("body", `Image ${n} isn’t one uploaded here. Remove it or upload it again.`);
    if (unfinishedUpload) {
      add("body", "A picture didn’t finish uploading. Remove its “Uploading image…” placeholder or add the picture again.");
    }
  }
  if (!isValidSlug(fields.slug)) add("slug", "Use lowercase letters, numbers and single hyphens, up to 80 characters.");
  else if (ctx.slugTaken) add("slug", "Another post already uses this slug.");
  if (!ctx.authorIds.includes(fields.authorId)) add("authorId", "Choose an author.");
  for (const id of fields.projectIds) if (!ctx.projectIds.includes(id)) add("projectIds", `Unknown project: ${id}.`);
  if (fields.coverUrl) {
    if (!isOwnCoverUrl(fields.coverUrl, ctx.cover.postId, ctx.cover.host)) {
      add("coverUrl", "The cover isn’t one uploaded for this post. Remove it and add it again.");
    }
    if (!fields.coverAlt.trim()) add("coverAlt", "Describe the cover image.");
  }
  if (fields.dateOverride !== null && !isRealDate(fields.dateOverride)) add("dateOverride", "Use a real date, like 2026-12-12.");
  return problems;
}

export type PublishPlan =
  | { ok: false; problems: PublishProblems }
  | {
      ok: true;
      /** The live columns to write, except the rendered `bodyHtml` and `readingMinutes`. */
      live: {
        slug: string;
        title: string;
        description: string;
        bodyMarkdown: string;
        coverUrl: string | null;
        coverAlt: string;
        authorId: string;
        projectIds: string[];
        date: string;
        firstPublishedAt: Date;
      };
    };

/**
 * Publish (a draft) or publish changes (a published post): validate the working copy, then say what
 * the live copy becomes. The first time, `firstPublishedAt` is `now` and `date` the override or
 * `today`; after that firstPublishedAt is kept and the date is the override if set, else kept (never reset to today); the slug stays the row's whatever the working copy says.
 */
export function planPublish(
  row: { slug: string; firstPublishedAt: Date | null; date: string | null; draft: Fields },
  ctx: { now: Date; today: string; slugTaken: boolean; authorIds: readonly string[]; projectIds: readonly string[]; cover: CoverCheck },
): PublishPlan {
  const { draft } = row;
  const locked = row.firstPublishedAt !== null;
  const slug = locked ? row.slug : draft.slug;
  const problems = validatePublish({ ...draft, slug }, { ...ctx, slugTaken: !locked && ctx.slugTaken });
  if (Object.keys(problems).length > 0) return { ok: false, problems };
  return {
    ok: true,
    live: {
      slug,
      title: draft.title,
      description: draft.description,
      bodyMarkdown: draft.body,
      coverUrl: draft.coverUrl,
      coverAlt: draft.coverAlt,
      authorId: draft.authorId,
      projectIds: draft.projectIds,
      date: locked ? (draft.dateOverride ?? row.date ?? ctx.today) : (draft.dateOverride ?? ctx.today),
      firstPublishedAt: row.firstPublishedAt ?? ctx.now,
    },
  };
}

/** Once first published the slug is the row's: whatever the request says, the working copy keeps it. */
export function lockSlug(fields: Fields, current: { slug: string; firstPublishedAt: Date | null }): Fields {
  return current.firstPublishedAt ? { ...fields, slug: current.slug } : fields;
}

/** A Postgres unique-constraint error (code 23505), whether the driver or Drizzle's wrapper threw it. */
export function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/** The date the admin's draft view shows: the override, else the live date the post already has, else today. */
export function draftViewDate(dateOverride: string | null, liveDate: string | null, today: string): string {
  return dateOverride ?? liveDate ?? today;
}
