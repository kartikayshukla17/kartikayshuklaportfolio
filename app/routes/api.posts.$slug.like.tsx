import { and, eq, sql } from "drizzle-orm";
import { createCookie } from "react-router";
import type { Route } from "./+types/api.posts.$slug.like";
import { getDb } from "~/db/client";
import { likes, rateLimits } from "~/db/schema";
import { checkRateLimit, toggleLike } from "~/lib/likes";
import { getPublishedPost } from "~/lib/posts.server";

const visitorIdCookie = createCookie("visitor_id", {
  httpOnly: true,
  sameSite: "lax",
  secure: true,
  path: "/",
  maxAge: 60 * 60 * 24 * 365 * 2, // long-lived: ~2 years
});

const RATE_LIMIT = { max: 20, windowMs: 10 * 60 * 1000 }; // 20 toggles per 10 minutes, per IP

async function readVisitorId(request: Request): Promise<{ id: string; isNew: boolean }> {
  const existing = await visitorIdCookie.parse(request.headers.get("Cookie"));
  if (typeof existing === "string" && existing) return { id: existing, isNew: false };
  return { id: crypto.randomUUID(), isNew: true };
}

function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

async function countFor(db: ReturnType<typeof getDb>, slug: string): Promise<number> {
  const [row] = await db.select({ count: sql<number>`count(*)` }).from(likes).where(eq(likes.slug, slug));
  return Number(row?.count ?? 0);
}

export async function loader({ request, params }: Route.LoaderArgs) {
  if (!(await getPublishedPost(params.slug))) return Response.json({ error: "Post not found" }, { status: 404 });
  const db = getDb();
  const { id: visitorId, isNew } = await readVisitorId(request);

  const [count, [mine]] = await Promise.all([
    countFor(db, params.slug),
    db.select().from(likes).where(and(eq(likes.slug, params.slug), eq(likes.visitorId, visitorId))),
  ]);

  const headers = new Headers();
  if (isNew) headers.append("Set-Cookie", await visitorIdCookie.serialize(visitorId));
  return Response.json({ count, liked: Boolean(mine) }, { headers });
}

export async function action({ request, params }: Route.ActionArgs) {
  if (!(await getPublishedPost(params.slug))) return Response.json({ error: "Post not found" }, { status: 404 });
  const db = getDb();
  const { id: visitorId, isNew } = await readVisitorId(request);
  const headers = new Headers();
  if (isNew) headers.append("Set-Cookie", await visitorIdCookie.serialize(visitorId));

  const key = `like:${clientIp(request)}`;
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

  if (!allowed) return Response.json({ error: "Too many requests" }, { status: 429, headers });

  const [mine] = await db
    .select()
    .from(likes)
    .where(and(eq(likes.slug, params.slug), eq(likes.visitorId, visitorId)));
  const { liked } = toggleLike(Boolean(mine));

  if (liked) {
    await db.insert(likes).values({ slug: params.slug, visitorId }).onConflictDoNothing();
  } else {
    await db.delete(likes).where(and(eq(likes.slug, params.slug), eq(likes.visitorId, visitorId)));
  }

  const count = await countFor(db, params.slug);
  return Response.json({ count, liked }, { headers });
}
