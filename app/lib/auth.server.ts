import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth";
import { emailOTP } from "better-auth/plugins";
import { like } from "drizzle-orm";
import { getDb } from "~/db/client";
import * as schema from "~/db/schema";
import { buildHandle, isAdminEmail, uniqueHandle, validateSignup } from "./auth";
import { sendOtpEmail } from "./email.server";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL;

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

          const base = buildHandle(firstName, company);
          const db = getDb();
          const clashes = await db
            .select({ handle: schema.user.handle })
            .from(schema.user)
            .where(like(schema.user.handle, `${base}%`));
          const handle = uniqueHandle(
            base,
            clashes.map((row) => row.handle),
          );

          return { data: { ...user, name: firstName, handle } };
        },
      },
    },
  },
});
