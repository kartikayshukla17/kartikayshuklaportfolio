import { eq } from "drizzle-orm";
import type { Route } from "./+types/api.comments.$id.photo";
import { getDb } from "~/db/client";
import { comments } from "~/db/schema";
import { isAdminEmail } from "~/lib/auth";
import { getAuth } from "~/lib/auth.server";
import { removeUserPhoto } from "~/lib/userPhoto.server";

/**
 * Admin only: removes the photo of a comment's author (clears their `image`, deletes the blob).
 * Keyed by comment so the public comments API never has to hand out user ids.
 */
export async function action({ request, params }: Route.ActionArgs) {
  if (request.method !== "DELETE") return Response.json({ error: "Method not allowed" }, { status: 405 });

  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session || !isAdminEmail(session.user.email, process.env.ADMIN_EMAIL)) {
    return Response.json({ error: "Not allowed" }, { status: 403 });
  }

  const db = getDb();
  const [row] = await db.select({ userId: comments.userId }).from(comments).where(eq(comments.id, params.id));
  if (!row?.userId) return Response.json({ error: "Not found" }, { status: 404 });

  const removed = await removeUserPhoto(db, row.userId);
  if (!removed) return Response.json({ error: "Not found" }, { status: 404 });

  return Response.json({ ok: true });
}
