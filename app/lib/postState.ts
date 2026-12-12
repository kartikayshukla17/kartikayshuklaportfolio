import { isValidSlug, slugify } from "./slug.ts";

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
