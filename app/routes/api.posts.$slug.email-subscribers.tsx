import * as Sentry from "@sentry/react-router";
import { eq } from "drizzle-orm";
import type { Route } from "./+types/api.posts.$slug.email-subscribers";
import { SITE_URL } from "~/data/site";
import { getDb } from "~/db/client";
import { postEmailSends, user } from "~/db/schema";
import { isAdminEmail } from "~/lib/auth";
import { getAuth } from "~/lib/auth.server";
import { sendNewPostEmail } from "~/lib/email.server";
import { getPublishedPost } from "~/lib/posts.server";
import { selectBatch, signUnsubscribeToken } from "~/lib/subscribers";

const BATCH_SIZE = 100; // Resend's free plan allows 100 emails a day.

export async function action({ request, params }: Route.ActionArgs) {
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });

  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session || !isAdminEmail(session.user.email, process.env.ADMIN_EMAIL)) {
    return Response.json({ error: "Not allowed" }, { status: 403 });
  }

  const post = await getPublishedPost(params.slug);
  if (!post) return Response.json({ error: "Post not found" }, { status: 404 });

  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) return Response.json({ error: "Not configured" }, { status: 500 });

  const db = getDb();
  const [subscribers, alreadySent] = await Promise.all([
    db.select({ id: user.id, email: user.email }).from(user).where(eq(user.wantsNewPosts, true)),
    db.select({ userId: postEmailSends.userId }).from(postEmailSends).where(eq(postEmailSends.slug, params.slug)),
  ]);

  const { batch, remaining } = selectBatch(
    subscribers.map((s) => s.id),
    alreadySent.map((s) => s.userId),
    BATCH_SIZE,
  );

  const byId = new Map(subscribers.map((s) => [s.id, s.email]));
  const postUrl = `${SITE_URL}/blog/${post.slug}`;

  for (const id of batch) {
    const email = byId.get(id);
    if (!email) continue;
    const unsubscribeUrl = `${SITE_URL}/unsubscribe?token=${encodeURIComponent(signUnsubscribeToken(id, secret))}`;
    try {
      await sendNewPostEmail(email, { postTitle: post.title, postUrl, unsubscribeUrl });
      await db.insert(postEmailSends).values({ slug: params.slug, userId: id }).onConflictDoNothing();
    } catch (err) {
      // Best-effort: this subscriber isn't recorded as sent, so a later click retries them. A failed
      // send was already reported by sendMail (Sentry skips the same error twice); a DB failure wasn't.
      Sentry.captureException(err, { tags: { area: "email-subscribers" } });
    }
  }

  const totalSentRows = await db
    .select({ userId: postEmailSends.userId })
    .from(postEmailSends)
    .where(eq(postEmailSends.slug, params.slug));

  return Response.json({ sentNow: batch.length, totalSent: totalSentRows.length, remaining });
}
