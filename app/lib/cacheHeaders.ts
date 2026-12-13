/** What a post page's response was, which decides how long anything may keep it. */
export type PostOutcome = "published" | "not-found" | "draft-as-admin" | "degraded";

const CACHE_CONTROL: Record<PostOutcome, string> = {
  // Same HTML for every visitor, so the CDN may hold it: fresh for a minute, then served stale while it refetches.
  published: "public, max-age=0, s-maxage=60, stale-while-revalidate=86400",
  // Never cached: a cached 404 would hide a post published a moment later.
  "not-found": "no-store",
  // The admin's working copy: only for them, and never kept by a browser or the CDN.
  "draft-as-admin": "private, no-store",
  // A page that rendered without its data because the database failed: an empty list must not be kept.
  degraded: "no-store",
};

export function cacheControl(outcome: PostOutcome): string {
  return CACHE_CONTROL[outcome];
}
