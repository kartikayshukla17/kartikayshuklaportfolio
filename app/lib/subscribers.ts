import { createHmac, timingSafeEqual } from "node:crypto";

/** `userId.signature` — stateless, so `/unsubscribe` works without a session or a DB round trip. */
export function signUnsubscribeToken(userId: string, secret: string): string {
  const signature = createHmac("sha256", secret).update(userId).digest("base64url");
  return `${userId}.${signature}`;
}

/** The signed-off user id, or null if the token is malformed, tampered with, or signed with a different secret. */
export function verifyUnsubscribeToken(token: string, secret: string): string | null {
  const i = token.lastIndexOf(".");
  if (i === -1) return null;

  const userId = token.slice(0, i);
  const signature = token.slice(i + 1);
  const expected = createHmac("sha256", secret).update(userId).digest("base64url");

  const given = Buffer.from(signature);
  const want = Buffer.from(expected);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  return userId;
}

/**
 * Up to `batchSize` subscribers who haven't been sent this post yet (Resend's free plan caps at
 * 100 emails a day) — a second click on a post that's already fully sent gets an empty batch,
 * not a resend.
 */
export function selectBatch(
  subscriberIds: readonly string[],
  alreadySentIds: readonly string[],
  batchSize: number,
): { batch: string[]; remaining: number } {
  const sent = new Set(alreadySentIds);
  const pending = subscriberIds.filter((id) => !sent.has(id));
  const batch = pending.slice(0, batchSize);
  return { batch, remaining: pending.length - batch.length };
}
