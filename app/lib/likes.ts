/** Flips a visitor's like on a post. The caller persists `liked`; `delta` is the count change. */
export function toggleLike(currentlyLiked: boolean): { liked: boolean; delta: -1 | 1 } {
  return currentlyLiked ? { liked: false, delta: -1 } : { liked: true, delta: 1 };
}

export type RateLimitState = { count: number; windowStart: number };

/**
 * A fixed window counter: `max` requests per `windowMs`, reset once the window has elapsed.
 * The caller persists `next` (in the database — this runs on serverless functions, so there's
 * no in-memory state between requests) and only skips the request past `max` for this window.
 */
export function checkRateLimit(
  state: RateLimitState | null,
  now: number,
  { max, windowMs }: { max: number; windowMs: number },
): { allowed: boolean; next: RateLimitState } {
  if (!state || now - state.windowStart >= windowMs) {
    return { allowed: true, next: { count: 1, windowStart: now } };
  }
  const count = state.count + 1;
  return { allowed: count <= max, next: { count, windowStart: state.windowStart } };
}
