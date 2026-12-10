import type { BetterAuthOptions } from "better-auth";
import { emailOTP } from "better-auth/plugins";
import { isAdminEmail, placeholderHandle, planNewUser, planProfileUpdate, sanitizeProfileWrites } from "./auth.ts";

const randomSuffix = () => crypto.randomUUID().replace(/-/g, "").slice(0, 8);

/** The user row as the session carries it (the fields the update hook reads). */
type SessionUser = {
  id: string;
  email: string;
  firstName: string;
  role: string | null;
  company: string | null;
  isAdult: boolean;
  profileComplete: boolean | null;
  handle: string;
  image?: string | null;
};

export type AuthDeps = {
  database: BetterAuthOptions["database"];
  adminEmail: string | undefined;
  sendOtp: (email: string, otp: string) => Promise<void>;
  /** `base`, numbered against every existing handle that starts with it (the holder's own row excluded, if any). */
  resolveUniqueHandle: (base: string, excludeUserId?: string) => Promise<string>;
};

/**
 * Everything Better Auth is configured with, minus the database and email side effects, which
 * come in as `deps`: auth.server.ts passes Drizzle/Neon and Resend, the tests an in-memory adapter
 * and a captured code. Importing this module touches no env, network or database.
 */
export function authOptions({ database, adminEmail, sendOtp, resolveUniqueHandle }: AuthDeps) {
  return {
    database,
    // Serverless: in-memory rate limiting wouldn't survive between invocations.
    rateLimit: { enabled: true, storage: "database" },
    session: { expiresIn: 60 * 60 * 24 * 90 }, // 90 days
    user: {
      additionalFields: {
        // Not required: an email-only sign-in has no profile yet; the create hook fills these in.
        firstName: { type: "string", required: false },
        role: { type: "string", required: false },
        company: { type: "string", required: false },
        // Better Auth checks required fields against the sign-in body before the create hook runs,
        // and input: false keeps the handle out of that body, so a required handle needs a default
        // or no new reader could sign up. The hook always replaces it; the default only has to be
        // a valid, unique placeholder. (required: false would also work, but would type
        // session.user.handle as optional everywhere.)
        handle: {
          type: "string",
          required: true,
          unique: true,
          input: false,
          defaultValue: () => placeholderHandle(randomSuffix()),
        },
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
          await sendOtp(email, otp);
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
                wantsNewPosts: input.wantsNewPosts,
                avatar: input.avatar,
              },
              { isAdmin: isAdminEmail(user.email, adminEmail), random: randomSuffix() },
            );
            const { handleBase, firstName, ...rest } = plan;
            const handle = handleBase ? await resolveUniqueHandle(handleBase) : plan.handle;
            // `rest` overwrites image, avatar and wantsNewPosts from the request (Better Auth
            // merges hook output over its input, so they are replaced, not dropped).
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
            const current = context?.context?.session?.user as SessionUser | undefined;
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
              { isAdmin: isAdminEmail(current.email, adminEmail) },
            );
            const next: Record<string, unknown> = { ...plan.data };

            if (isAdminEmail(current.email, adminEmail)) {
              next.role = null;
              next.company = null;
            }
            if (typeof next.firstName === "string" && plan.handleBase === undefined) next.name = next.firstName;
            if (plan.handleBase) {
              next.handle = await resolveUniqueHandle(plan.handleBase, current.id);
              next.name = next.firstName ?? current.firstName;
            }
            const safe = sanitizeProfileWrites(next, { handle: current.handle, image: current.image ?? null });

            return { data: safe };
          },
        },
      },
    },
  } satisfies BetterAuthOptions;
}
