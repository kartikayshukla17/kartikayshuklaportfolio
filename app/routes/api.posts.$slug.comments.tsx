import { and, asc, eq } from "drizzle-orm";
import type { Route } from "./+types/api.posts.$slug.comments";
import { getDb } from "~/db/client";
import { comments, rateLimits, user } from "~/db/schema";
import { auth } from "~/lib/auth.server";
import { checkRateLimit } from "~/lib/likes";
import { validateCommentText } from "~/lib/comments";

const RATE_LIMIT = { max: 5, windowMs: 10 * 60 * 1000 }; // 5 comments per 10 minutes, per account

export async function loader({ params }: Route.LoaderArgs) {
  const db = getDb();
  const rows = await db
    .select({
      id: comments.id,
      text: comments.text,
      parentId: comments.parentId,
      createdAt: comments.createdAt,
      deleted: comments.deleted,
      handle: user.handle,
    })
    .from(comments)
    .innerJoin(user, eq(user.id, comments.userId))
    .where(and(eq(comments.slug, params.slug), eq(comments.deleted, false)))
    .orderBy(asc(comments.createdAt));

  return Response.json({ comments: rows });
}

export async function action({ request, params }: Route.ActionArgs) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in to comment" }, { status: 401 });

  const body = await request.json();
  const text = String(body?.text ?? "");
  const error = validateCommentText(text);
  if (error) return Response.json({ error }, { status: 400 });

  const db = getDb();
  const key = `comment:${session.user.id}`;
  const [limitRow] = await db.select().from(rateLimits).where(eq(rateLimits.key, key));
  const { allowed, next } = checkRateLimit(
    limitRow ? { count: limitRow.count, windowStart: limitRow.windowStart.getTime() } : null,
    Date.now(),
    RATE_LIMIT,
  );
  await db
    .insert(rateLimits)
    .values({ key, count: next.count, windowStart: new Date(next.windowStart) })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: { count: next.count, windowStart: new Date(next.windowStart) },
    });
  if (!allowed) return Response.json({ error: "Too many comments. Try again later." }, { status: 429 });

  const [comment] = await db
    .insert(comments)
    .values({ id: crypto.randomUUID(), slug: params.slug, userId: session.user.id, text })
    .returning({ id: comments.id, text: comments.text, parentId: comments.parentId, createdAt: comments.createdAt });

  return Response.json({ comment: { ...comment, deleted: false, handle: session.user.handle } });
}
