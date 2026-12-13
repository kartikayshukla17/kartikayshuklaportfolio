import * as Sentry from "@sentry/react-router";
import { and, asc, eq } from "drizzle-orm";
import type { Route } from "./+types/api.posts.$slug.comments";
import { getDb } from "~/db/client";
import { comments, rateLimits, user } from "~/db/schema";
import { isAdminEmail } from "~/lib/auth";
import { getAuth } from "~/lib/auth.server";
import { commentGate, commentVisibility, publicComment, validateCommentText } from "~/lib/comments";
import { sendNewCommentNoticeEmail, sendReplyNotificationEmail } from "~/lib/email.server";
import { checkRateLimit } from "~/lib/likes";
import { ourBlobHost } from "~/lib/userPhoto.server";
import { SITE_URL } from "~/data/site";
import { getPublishedPost } from "~/lib/posts.server";

const RATE_LIMIT = { max: 5, windowMs: 10 * 60 * 1000 }; // 5 comments per 10 minutes, per account

export async function loader({ params }: Route.LoaderArgs) {
  if (!(await getPublishedPost(params.slug))) return Response.json({ error: "Post not found" }, { status: 404 });
  const db = getDb();
  const rows = await db
    .select({
      id: comments.id,
      text: comments.text,
      parentId: comments.parentId,
      createdAt: comments.createdAt,
      deleted: comments.deleted,
      // Only to check the photo is this author's own (publicComment); never sent.
      authorId: user.id,
      handle: user.handle,
      avatar: user.avatar,
      image: user.image,
    })
    .from(comments)
    .leftJoin(user, eq(user.id, comments.userId))
    .where(eq(comments.slug, params.slug))
    .orderBy(asc(comments.createdAt));

  const parentIds = new Set(rows.map((r) => r.parentId).filter((id): id is string => id !== null));
  const storeHost = ourBlobHost();

  const visible = rows
    .map((r) => {
      const visibility = commentVisibility(r.deleted, parentIds.has(r.id));
      if (visibility === "hidden") return null;
      const shown = publicComment(r, storeHost);
      if (visibility === "deleted") return { ...shown, text: "", handle: null, avatar: null, image: null };
      return shown;
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  return Response.json({ comments: visible });
}

export async function action({ request, params }: Route.ActionArgs) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in to comment" }, { status: 401 });

  if (commentGate({ profileComplete: (session.user as { profileComplete?: boolean }).profileComplete === true })) {
    return Response.json({ error: "Finish your profile to comment", code: "profile-incomplete" }, { status: 403 });
  }

  const isAdmin = isAdminEmail(session.user.email, process.env.ADMIN_EMAIL);
  const body = await request.json();
  const text = String(body?.text ?? "");
  const parentId = body?.parentId ? String(body.parentId) : null;

  if (parentId && !isAdmin) return Response.json({ error: "Only Kartikay can reply" }, { status: 403 });

  const error = validateCommentText(text);
  if (error) return Response.json({ error }, { status: 400 });

  const post = await getPublishedPost(params.slug);
  if (!post) return Response.json({ error: "Post not found" }, { status: 404 });

  const db = getDb();

  let replyToUserId: string | null = null;
  if (parentId) {
    const [parent] = await db
      .select({ userId: comments.userId })
      .from(comments)
      .where(and(eq(comments.id, parentId), eq(comments.slug, params.slug)));
    if (!parent) return Response.json({ error: "Comment not found" }, { status: 404 });
    replyToUserId = parent.userId;
  }

  if (!isAdmin) {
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
  }

  const [comment] = await db
    .insert(comments)
    .values({ id: crypto.randomUUID(), slug: params.slug, userId: session.user.id, text, parentId })
    .returning({ id: comments.id, text: comments.text, parentId: comments.parentId, createdAt: comments.createdAt });

  const postTitle = post.title;
  const postUrl = `${SITE_URL}/blog/${post.slug}`;

  try {
    if (replyToUserId) {
      const [replyTo] = await db.select({ email: user.email }).from(user).where(eq(user.id, replyToUserId));
      if (replyTo) await sendReplyNotificationEmail(replyTo.email, { postTitle, postUrl, replyText: text });
    } else if (!isAdmin && process.env.ADMIN_EMAIL) {
      await sendNewCommentNoticeEmail(process.env.ADMIN_EMAIL, {
        postTitle,
        postUrl,
        handle: session.user.handle,
        commentText: text,
      });
    }
  } catch (err) {
    // Best-effort: the comment is saved either way, even if the notification email fails. A failed
    // send was already reported by sendMail (Sentry skips the same error twice); a DB failure wasn't.
    Sentry.captureException(err, { tags: { area: "comments" } });
  }

  return Response.json({ comment: { ...comment, deleted: false,
      handle: session.user.handle,
      avatar: (session.user as { avatar?: string | null }).avatar ?? null,
      image: publicComment({ authorId: session.user.id, image: session.user.image ?? null }, ourBlobHost()).image,
    },
  });
}
