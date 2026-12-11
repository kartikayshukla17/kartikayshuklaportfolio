import type { Route } from "./+types/api.comments.$id";
import { getDb } from "~/db/client";
import { isAdminEmail } from "~/lib/auth";
import { getAuth } from "~/lib/auth.server";
import { deleteOrMarkComment } from "~/lib/commentModeration.server";

/** Admin only: deletes a comment. One with a reply is soft-deleted (text cleared, kept as a
 * "comment deleted" marker so the reply still reads); one with no reply is removed outright. */
export async function action({ request, params }: Route.ActionArgs) {
  if (request.method !== "DELETE") return Response.json({ error: "Method not allowed" }, { status: 405 });

  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session || !isAdminEmail(session.user.email, process.env.ADMIN_EMAIL)) {
    return Response.json({ error: "Not allowed" }, { status: 403 });
  }

  await deleteOrMarkComment(getDb(), params.id);

  return Response.json({ ok: true });
}
