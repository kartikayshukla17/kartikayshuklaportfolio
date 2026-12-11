import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth";
import { and, like, ne } from "drizzle-orm";
import { getDb } from "~/db/client";
import * as schema from "~/db/schema";
import { uniqueHandle } from "./auth";
import { authOptions } from "./authOptions";
import { sendOtpEmail } from "./email.server";

/** `base`, numbered against every existing handle that starts with it (the holder's own row excluded, if any). */
async function resolveUniqueHandle(base: string, excludeUserId?: string): Promise<string> {
  const db = getDb();
  const clashes = await db
    .select({ handle: schema.user.handle })
    .from(schema.user)
    .where(
      excludeUserId
        ? and(like(schema.user.handle, `${base}%`), ne(schema.user.id, excludeUserId))
        : like(schema.user.handle, `${base}%`),
    );
  return uniqueHandle(
    base,
    clashes.map((row) => row.handle),
  );
}

function createAuth() {
  return betterAuth(
    authOptions({
      database: drizzleAdapter(getDb(), { provider: "pg", schema }),
      adminEmail: process.env.ADMIN_EMAIL,
      sendOtp: sendOtpEmail,
      resolveUniqueHandle,
    }),
  );
}

export type Auth = ReturnType<typeof createAuth>;

let cached: Auth | undefined;

/**
 * Lazy, like getDb: the whole server is one bundle, so building auth when this module loads would
 * make every page — the build's prerender included — fail without DATABASE_URL. Only requests that
 * actually use auth need it.
 */
export function getAuth(): Auth {
  cached ??= createAuth();
  return cached;
}
