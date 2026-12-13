import type { PostFields } from "../db/schema.ts";

const MAX_BODY = 300_000;
const MAX_LINE = 2_000;

const isString = (v: unknown, max = MAX_LINE): v is string => typeof v === "string" && v.length <= max;

/** Checks the untrusted JSON of an autosave request; null means refuse it. */
export function parseAutosaveBody(input: unknown): { fields: PostFields; draftVersion: number } | null {
  if (typeof input !== "object" || input === null) return null;
  const { fields: f, draftVersion } = input as { fields?: Record<string, unknown>; draftVersion?: unknown };
  if (typeof draftVersion !== "number" || !Number.isInteger(draftVersion) || draftVersion < 0) return null;
  if (typeof f !== "object" || f === null) return null;
  if (!isString(f.title) || !isString(f.slug) || !isString(f.description) || !isString(f.body, MAX_BODY)) return null;
  if (!(f.coverUrl === null || isString(f.coverUrl)) || !isString(f.coverAlt) || !isString(f.authorId)) return null;
  if (!Array.isArray(f.projectIds) || f.projectIds.length > 50 || !f.projectIds.every((p) => isString(p, 100))) return null;
  if (!(f.dateOverride === null || (isString(f.dateOverride) && /^\d{4}-\d{2}-\d{2}$/.test(f.dateOverride)))) return null;
  return {
    draftVersion,
    fields: {
      title: f.title,
      slug: f.slug,
      description: f.description,
      body: f.body,
      coverUrl: f.coverUrl,
      coverAlt: f.coverAlt,
      authorId: f.authorId,
      projectIds: f.projectIds as string[],
      dateOverride: f.dateOverride,
    },
  };
}
