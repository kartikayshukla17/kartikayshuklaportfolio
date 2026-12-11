import { eq } from "drizzle-orm";
import type { Route } from "./+types/api.account";
import { getDb } from "~/db/client";
import { comments, user } from "~/db/schema";
import { getAuth } from "~/lib/auth.server";
import { deleteOrMarkComment } from "~/lib/commentModeration.server";
import { deleteAvatarBlob } from "~/lib/userPhoto.server";

/**
 * Deletes the signed-in user's account: their comments (soft-deleted if one has a reply from
 * Kartikay, otherwise removed), then the user row itself — which cascades sessions and linked
 * accounts — then their uploaded photo's blob, best effort. Requires a fresh 6-digit code on the
 * same channel as signing in, confirming it's really the account holder and not just whoever is
 * holding the long-lived session cookie.
 */
export async function action({ request }: Route.ActionArgs) {
  if (request.method !== "DELETE") return Response.json({ error: "Method not allowed" }, { status: 405 });

  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in first" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const otp = String(body?.otp ?? "");
  if (!otp) return Response.json({ error: "Enter the code" }, { status: 400 });

  try {
    await getAuth().api.checkVerificationOTP({ body: { email: session.user.email, otp, type: "sign-in" } });
  } catch {
    return Response.json({ error: "wrong-or-expired" }, { status: 400 });
  }

  const db = getDb();
  const [account] = await db.select({ image: user.image }).from(user).where(eq(user.id, session.user.id));
  const rows = await db.select({ id: comments.id }).from(comments).where(eq(comments.userId, session.user.id));
  for (const row of rows) {
    await deleteOrMarkComment(db, row.id, { clearAuthor: true });
  }
  await db.delete(user).where(eq(user.id, session.user.id));
  await deleteAvatarBlob(account?.image, session.user.id);

  return Response.json({ ok: true });
}
