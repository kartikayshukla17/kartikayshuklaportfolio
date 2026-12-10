import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth";
import { emailOTP } from "better-auth/plugins";
import { and, like, ne } from "drizzle-orm";
import { getDb } from "~/db/client";
import * as schema from "~/db/schema";
import { parseAvatarSettings, serializeAvatarSettings } from "./avatar";
import { isAdminEmail, planNewUser, planProfileUpdate, uniqueHandle } from "./auth";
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
      // Not required: an email-only sign-in has no profile yet; the create hook fills these in.
      firstName: { type: "string", required: false },
      role: { type: "string", required: false },
      company: { type: "string", required: false },
      handle: { type: "string", required: true, unique: true, input: false },
      isAdult: { type: "boolean", required: false },
      wantsNewPosts: { type: "boolean", required: false, defaultValue: false },
      profileComplete: { type: "boolean", required: false, defaultValue: false, input: false },
      avatar: { type: "string", required: false },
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
          const input = user as Record<string, unknown>;
          const plan = planNewUser(
            {
              firstName: typeof input.firstName === "string" ? input.firstName : undefined,
              role: typeof input.role === "string" ? input.role : undefined,
              company: typeof input.company === "string" ? input.company : undefined,
              isAdult: input.isAdult === true,
            },
            { isAdmin: isAdminEmail(user.email, ADMIN_EMAIL), random: crypto.randomUUID().replace(/-/g, "").slice(0, 8) },
          );
          const { handleBase, firstName, ...rest } = plan;
          const handle = handleBase ? await resolveUniqueHandle(handleBase) : plan.handle;
          return { data: { ...user, ...rest, firstName, name: firstName, handle } };
        },
      },
      update: {
        /**
         * Finishes or rebuilds the profile (planProfileUpdate decides) — comments only store a
         * userId, so updating the one row here is what makes every past comment show the new
         * handle. `data` is only the changed fields, so the pre-update row (for the fields that
         * aren't changing) comes from the session the /update-user endpoint already loaded.
         */
        before: async (data, context) => {
          const current = context?.context?.session?.user as
            | (typeof schema.user.$inferSelect & { email: string })
            | undefined;
          if (!current) return;

          const plan = planProfileUpdate(
            {
              firstName: current.firstName,
              role: current.role,
              company: current.company,
              isAdult: current.isAdult,
              profileComplete: current.profileComplete === true,
            },
            data,
            { isAdmin: isAdminEmail(current.email, ADMIN_EMAIL) },
          );
          const next: Record<string, unknown> = { ...plan.data };

          if (isAdminEmail(current.email, ADMIN_EMAIL)) {
            next.role = null;
            next.company = null;
          }
          if (typeof next.firstName === "string" && plan.handleBase === undefined) next.name = next.firstName;
          if (plan.handleBase) {
            next.handle = await resolveUniqueHandle(plan.handleBase, current.id);
            next.name = next.firstName ?? current.firstName;
          }
          if (typeof next.avatar === "string") {
            next.avatar = serializeAvatarSettings(parseAvatarSettings(next.avatar, String(next.handle ?? current.handle)));
          }

          return { data: next };
        },
      },
    },
  },
});
