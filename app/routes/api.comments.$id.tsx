import { eq } from "drizzle-orm";
import type { Route } from "./+types/api.comments.$id";
import { getDb } from "~/db/client";
import { comments } from "~/db/schema";
import { isAdminEmail } from "~/lib/auth";
import { auth } from "~/lib/auth.server";

/** Admin only: deletes a comment. One with a reply is soft-deleted (text cleared, kept as a
 * "comment deleted" marker so the reply still reads); one with no reply is removed outright. */
export async function action({ request, params }: Route.ActionArgs) {
  if (request.method !== "DELETE") return Response.json({ error: "Method not allowed" }, { status: 405 });

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session || !isAdminEmail(session.user.email, process.env.ADMIN_EMAIL)) {
    return Response.json({ error: "Not allowed" }, { status: 403 });
  }

  const db = getDb();
  const [reply] = await db.select({ id: comments.id }).from(comments).where(eq(comments.parentId, params.id));

  if (reply) {
    await db.update(comments).set({ deleted: true, text: "" }).where(eq(comments.id, params.id));
  } else {
    await db.delete(comments).where(eq(comments.id, params.id));
  }

  return Response.json({ ok: true });
}
