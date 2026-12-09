import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth";
import { emailOTP } from "better-auth/plugins";
import { and, like, ne } from "drizzle-orm";
import { getDb } from "~/db/client";
import * as schema from "~/db/schema";
import { buildHandle, isAdminEmail, uniqueHandle, validateSignup } from "./auth";
import { sendOtpEmail } from "./email.server";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL;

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

export const auth = betterAuth({
  database: drizzleAdapter(getDb(), { provider: "pg", schema }),
  // Serverless: in-memory rate limiting wouldn't survive between invocations.
  rateLimit: { enabled: true, storage: "database" },
  session: { expiresIn: 60 * 60 * 24 * 90 }, // 90 days
  user: {
    additionalFields: {
      firstName: { type: "string", required: true },
      role: { type: "string", required: false },
      company: { type: "string", required: false },
      handle: { type: "string", required: true, unique: true, input: false },
      isAdult: { type: "boolean", required: true },
      wantsNewPosts: { type: "boolean", required: false, defaultValue: false },
    },
  },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 60 * 10, // 10 minutes
      storeOTP: "hashed",
      sendVerificationOTP: async ({ email, otp }) => {
        await sendOtpEmail(email, otp);
      },
    }),
  ],
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const isAdmin = isAdminEmail(user.email, ADMIN_EMAIL);
          const firstName = String((user as Record<string, unknown>).firstName ?? "");
          const role = String((user as Record<string, unknown>).role ?? "");
          const company = String((user as Record<string, unknown>).company ?? "");
          const isAdult = Boolean((user as Record<string, unknown>).isAdult);

          if (validateSignup({ firstName, role, company, isAdult }, { isAdmin }).length > 0) {
            return false;
          }

          if (isAdmin) {
            return { data: { ...user, name: firstName, role: null, company: null, handle: "kartikay" } };
          }

          const handle = await resolveUniqueHandle(buildHandle(firstName, company));
          return { data: { ...user, name: firstName, handle } };
        },
      },
      update: {
        /**
         * Rebuilds the handle whenever firstName or company changes (T9) — comments only store a
         * userId, so updating the one row here is what makes every past comment show the new
         * handle. `data` is only the changed fields, so the pre-update row (for the fields that
         * aren't changing) comes from the session the /update-user endpoint already loaded.
         */
        before: async (data, context) => {
          const current = context?.context?.session?.user as
            | (typeof schema.user.$inferSelect & { email: string })
            | undefined;
          if (!current) return;

          if (isAdminEmail(current.email, ADMIN_EMAIL)) {
            return { data: { ...data, role: null, company: null } };
          }

          if (data.firstName === undefined && data.company === undefined) return;

          const firstName = typeof data.firstName === "string" ? data.firstName : current.firstName;
          const company = typeof data.company === "string" ? data.company : current.company ?? "";
          const handle = await resolveUniqueHandle(buildHandle(firstName, company), current.id);

          return { data: { ...data, name: firstName, handle } };
        },
      },
    },
  },
});
