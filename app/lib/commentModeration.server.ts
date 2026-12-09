import { eq } from "drizzle-orm";
import type { Db } from "~/db/client";
import { comments } from "~/db/schema";

/**
 * Deletes a comment outright if nothing replies to it; otherwise soft-deletes it (text cleared,
 * `deleted` set) so a reply from Kartikay still reads in context. `clearAuthor` additionally
 * detaches the comment from its author — used when the author's whole account is going away
 * (T10), since `userId` can't keep pointing at a row that's about to stop existing.
 */
export async function deleteOrMarkComment(
  db: Db,
  id: string,
  { clearAuthor = false }: { clearAuthor?: boolean } = {},
): Promise<void> {
  const [reply] = await db.select({ id: comments.id }).from(comments).where(eq(comments.parentId, id));

  if (reply) {
    await db
      .update(comments)
      .set({ deleted: true, text: "", ...(clearAuthor ? { userId: null } : {}) })
      .where(eq(comments.id, id));
  } else {
    await db.delete(comments).where(eq(comments.id, id));
  }
}
