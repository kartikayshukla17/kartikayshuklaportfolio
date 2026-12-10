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

export const auth = betterAuth(
  authOptions({
    database: drizzleAdapter(getDb(), { provider: "pg", schema }),
    adminEmail: process.env.ADMIN_EMAIL,
    sendOtp: sendOtpEmail,
    resolveUniqueHandle,
  }),
);
