import * as Sentry from "@sentry/react-router";
import { del } from "@vercel/blob";
import { eq } from "drizzle-orm";
import type { Db } from "~/db/client";
import { user } from "~/db/schema";
import { blobStoreHost, isOwnAvatarUrl } from "./auth";

/** Our Blob store's public host, from BLOB_READ_WRITE_TOKEN; null (accept no photo URL) without one. */
export function ourBlobHost(): string | null {
  return blobStoreHost(process.env.BLOB_READ_WRITE_TOKEN);
}

/**
 * Best effort: deletes `url` from Vercel Blob if it's one of this user's own uploads. A failure
 * (no BLOB_READ_WRITE_TOKEN locally, a Blob outage) is logged, never thrown, so it can't block
 * clearing `user.image` or deleting an account. Anything else — another user's blob, a URL that
 * isn't ours — is left alone.
 */
export async function deleteAvatarBlob(url: string | null | undefined, userId: string): Promise<void> {
  if (!isOwnAvatarUrl(url, userId, ourBlobHost())) return;
  try {
    await del(url);
  } catch (err) {
    console.error("Couldn't delete avatar blob", url, err);
    Sentry.captureException(err, { tags: { area: "avatar" } });
  }
}

async function currentImage(db: Db, userId: string): Promise<string | null | undefined> {
  const [row] = await db.select({ image: user.image }).from(user).where(eq(user.id, userId));
  return row ? row.image : undefined;
}

/** Saves a freshly uploaded photo (the caller has checked `url` with isOwnAvatarUrl), then drops the old blob. */
export async function setUserPhoto(db: Db, userId: string, url: string): Promise<void> {
  const previous = await currentImage(db, userId);
  await db.update(user).set({ image: url, updatedAt: new Date() }).where(eq(user.id, userId));
  if (previous && previous !== url) await deleteAvatarBlob(previous, userId);
}

/** Clears the user's photo and deletes its blob. False when there was no photo to remove. */
export async function removeUserPhoto(db: Db, userId: string): Promise<boolean> {
  const previous = await currentImage(db, userId);
  if (!previous) return false;
  await db.update(user).set({ image: null, updatedAt: new Date() }).where(eq(user.id, userId));
  await deleteAvatarBlob(previous, userId);
  return true;
}
