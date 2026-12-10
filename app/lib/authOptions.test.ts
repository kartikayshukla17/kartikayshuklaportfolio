import { test } from "node:test";
import assert from "node:assert/strict";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { uniqueHandle } from "./auth.ts";
import { authOptions } from "./authOptions.ts";

/**
 * The real Better Auth configuration over an in-memory database: no Neon, no email (the code is
 * captured from sendVerificationOTP), no network.
 */
function makeAuth() {
  const db: Record<string, Record<string, unknown>[]> = {
    user: [],
    session: [],
    account: [],
    verification: [],
    rateLimit: [],
  };
  const codes = new Map<string, string>();
  const auth = betterAuth({
    ...authOptions({
      database: memoryAdapter(db),
      adminEmail: "admin@example.com",
      sendOtp: async (email, otp) => {
        codes.set(email, otp);
      },
      resolveUniqueHandle: async (base, excludeUserId) =>
        uniqueHandle(
          base,
          db.user.filter((u) => u.id !== excludeUserId).map((u) => String(u.handle)),
        ),
    }),
    secret: "test-secret-that-is-at-least-32-characters-long",
    baseURL: "http://localhost:3000",
    logger: { disabled: true },
  });
  return { auth, db, codes };
}

async function signInNew(extra: Record<string, unknown> = {}) {
  const { auth, db, codes } = makeAuth();
  const email = "reader@example.org";
  await auth.api.sendVerificationOTP({ body: { email, type: "sign-in" } });
  const otp = codes.get(email);
  assert.ok(otp, "a code was sent");
  await auth.api.signInEmailOTP({ body: { email, otp, ...extra } as { email: string; otp: string } });
  const stored = db.user.find((u) => u.email === email);
  assert.ok(stored, "the user was created");
  return stored;
}

test("a brand-new reader can sign in with just an email and a code", async () => {
  const user = await signInNew();
  assert.match(String(user.handle), /^new\.[a-z0-9]{8}$/);
  assert.equal(user.profileComplete, false);
  assert.equal(user.image ?? null, null);
  assert.equal(user.avatar ?? null, null);
});

test("sign-up never stores an image or an oversized avatar from the request body", async () => {
  const user = await signInNew({ image: "https://evil.example/x.png", avatar: "y".repeat(3000) });
  assert.equal(user.image ?? null, null);
  assert.equal(user.avatar ?? null, null);
});

test("sign-up never stores a malformed avatar or a non-boolean wantsNewPosts", async () => {
  const user = await signInNew({ avatar: "{not json", wantsNewPosts: "y".repeat(3000) });
  assert.equal(user.avatar ?? null, null);
  assert.equal(user.wantsNewPosts, false);
});

test("sign-up cannot set profileComplete or the handle", async () => {
  const user = await signInNew({ profileComplete: true, handle: "kartikay" });
  assert.equal(user.profileComplete, false);
  assert.match(String(user.handle), /^new\.[a-z0-9]{8}$/);
});

test("a sign-up that carries a full profile gets its real handle", async () => {
  const user = await signInNew({ firstName: "Priya", role: "professional", company: "Stripe", isAdult: true });
  assert.equal(user.handle, "priya.stripe");
  assert.equal(user.name, "Priya");
  assert.equal(user.profileComplete, true);
});
