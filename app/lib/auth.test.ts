import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildHandle,
  companyFromEmailDomain,
  isAdminEmail,
  isValidEmail,
  uniqueHandle,
  validateSignup,
} from "./auth.ts";

test("buildHandle slugs the name and company, lowercase ASCII", () => {
  assert.equal(buildHandle("Priya", "Stripe"), "priya.stripe");
  assert.equal(buildHandle("Rahul", "IIT Delhi"), "rahul.iitdelhi");
});

test("buildHandle strips symbols and accents down to ASCII", () => {
  assert.equal(buildHandle("José!!", "Acme & Co."), "jos.acmeco");
});

test("uniqueHandle keeps the base when there's no clash", () => {
  assert.equal(uniqueHandle("priya.stripe", []), "priya.stripe");
  assert.equal(uniqueHandle("priya.stripe", ["someone.else"]), "priya.stripe");
});

test("uniqueHandle numbers the second clash as 2, not 1", () => {
  assert.equal(uniqueHandle("priya.stripe", ["priya.stripe"]), "priya.stripe2");
});

test("uniqueHandle keeps counting past existing numbered clashes", () => {
  assert.equal(
    uniqueHandle("priya.stripe", ["priya.stripe", "priya.stripe2", "priya.stripe3"]),
    "priya.stripe4",
  );
});

test("companyFromEmailDomain titlecases a work domain", () => {
  assert.equal(companyFromEmailDomain("priya@stripe.com"), "Stripe");
  assert.equal(companyFromEmailDomain("dev@mail.stripe.com"), "Stripe");
});

test("companyFromEmailDomain returns undefined for free-mail domains", () => {
  assert.equal(companyFromEmailDomain("a@gmail.com"), undefined);
  assert.equal(companyFromEmailDomain("a@outlook.com"), undefined);
  assert.equal(companyFromEmailDomain("a@icloud.com"), undefined);
});

test("companyFromEmailDomain returns undefined for a malformed email", () => {
  assert.equal(companyFromEmailDomain("not-an-email"), undefined);
});

test("isAdminEmail compares case-insensitively", () => {
  assert.equal(isAdminEmail("Kartikay@Example.com", "kartikay@example.com"), true);
  assert.equal(isAdminEmail("someone@example.com", "kartikay@example.com"), false);
});

test("isAdminEmail is false when no admin email is configured", () => {
  assert.equal(isAdminEmail("kartikay@example.com", undefined), false);
});

const validFields = {
  firstName: "Priya",
  role: "professional" as const,
  company: "Stripe",
  isAdult: true,
};

test("validateSignup passes with every field filled and 18+ checked", () => {
  assert.deepEqual(validateSignup(validFields, { isAdmin: false }), []);
});

test("validateSignup requires a first name", () => {
  const errors = validateSignup({ ...validFields, firstName: "" }, { isAdmin: false });
  assert.deepEqual(errors, ["firstName"]);
});

test("validateSignup requires a role and company for a regular signup", () => {
  const errors = validateSignup({ ...validFields, role: "", company: "" }, { isAdmin: false });
  assert.deepEqual(errors, ["role", "company"]);
});

test("validateSignup requires the 18+ box to be checked", () => {
  const errors = validateSignup({ ...validFields, isAdult: false }, { isAdmin: false });
  assert.deepEqual(errors, ["isAdult"]);
});

test("validateSignup skips role and company for the admin", () => {
  const errors = validateSignup({ ...validFields, role: "", company: "" }, { isAdmin: true });
  assert.deepEqual(errors, []);
});

test("isValidEmail accepts an ordinary address", () => {
  assert.equal(isValidEmail("priya@stripe.com"), true);
});

test("isValidEmail rejects addresses with no @, no domain, or a space", () => {
  assert.equal(isValidEmail("priya"), false);
  assert.equal(isValidEmail("priya@stripe"), false);
  assert.equal(isValidEmail("priya @stripe.com"), false);
});

import { placeholderHandle, planNewUser, planProfileUpdate } from "./auth.ts";

test("placeholderHandle always has a dot", () => {
  const h = placeholderHandle("ab12cd");
  assert.equal(h, "new.ab12cd");
  assert.ok(h.includes("."));
  assert.notEqual(h, "kartikay");
});

test("planNewUser with an email only gives an unfinished account", () => {
  const plan = planNewUser({}, { isAdmin: false, random: "x1y2" });
  assert.equal(plan.firstName, "");
  assert.equal(plan.isAdult, false);
  assert.equal(plan.handle, "new.x1y2");
  assert.equal(plan.profileComplete, false);
  assert.equal(plan.handleBase, undefined);
});

test("planNewUser with a full profile is complete", () => {
  const plan = planNewUser(
    { firstName: " Priya ", role: "Engineer", company: " Stripe ", isAdult: true },
    { isAdmin: false, random: "x1y2" },
  );
  assert.equal(plan.firstName, "Priya");
  assert.equal(plan.role, "Engineer");
  assert.equal(plan.company, "Stripe");
  assert.equal(plan.isAdult, true);
  assert.equal(plan.profileComplete, true);
  assert.equal(plan.handleBase, "priya.stripe");
});

test("planNewUser for the admin", () => {
  const plan = planNewUser({ firstName: "Kartikay", role: "x", company: "y" }, { isAdmin: true, random: "x1y2" });
  assert.equal(plan.handle, "kartikay");
  assert.equal(plan.role, null);
  assert.equal(plan.company, null);
  assert.equal(plan.profileComplete, true);
  assert.equal(planNewUser({}, { isAdmin: true, random: "x1y2" }).profileComplete, false);
});

test("planNewUser never takes an image: the photo route is its only writer", () => {
  assert.equal(planNewUser({}, { isAdmin: false, random: "x1y2" }).image, null);
  assert.equal(planNewUser({ firstName: "K" }, { isAdmin: true, random: "x1y2" }).image, null);
});

test("planNewUser keeps a valid avatar in canonical form and nulls anything else", () => {
  const opts = { isAdmin: false, random: "x1y2" };
  assert.equal(planNewUser({}, opts).avatar, null);
  assert.equal(
    planNewUser({ avatar: '{"options":{"hair":["short01"],"bogus":["x"]},"seed":"abc"}' }, opts).avatar,
    '{"seed":"abc","options":{"hair":["short01"]}}',
  );
  assert.equal(planNewUser({ avatar: "y".repeat(3000) }, opts).avatar, null);
  assert.equal(planNewUser({ avatar: "{not json" }, opts).avatar, null);
  assert.equal(planNewUser({ avatar: '{"seed":""}' }, opts).avatar, null);
  assert.equal(planNewUser({ avatar: { seed: "abc" } }, opts).avatar, null);
  assert.equal(planNewUser({ avatar: '{"seed":"k"}' }, { isAdmin: true, random: "x1y2" }).avatar, '{"seed":"k","options":{}}');
});

test("planNewUser stores wantsNewPosts only as a real boolean", () => {
  const opts = { isAdmin: false, random: "x1y2" };
  assert.equal(planNewUser({}, opts).wantsNewPosts, false);
  assert.equal(planNewUser({ wantsNewPosts: true }, opts).wantsNewPosts, true);
  assert.equal(planNewUser({ wantsNewPosts: "yes" }, opts).wantsNewPosts, false);
});

const unfinished = { firstName: "", role: null, company: null, isAdult: false, profileComplete: false };

test("planProfileUpdate completes a profile", () => {
  const plan = planProfileUpdate(
    unfinished,
    { firstName: "Priya", role: "Engineer", company: "Stripe", isAdult: true },
    { isAdmin: false },
  );
  assert.equal(plan.data.profileComplete, true);
  assert.equal(plan.handleBase, "priya.stripe");
});

test("planProfileUpdate ignores client profileComplete", () => {
  const plan = planProfileUpdate(unfinished, { profileComplete: true }, { isAdmin: false });
  assert.equal("profileComplete" in plan.data, false);
  assert.equal(plan.handleBase, undefined);
});

const complete = { firstName: "Priya", role: "Engineer", company: "Stripe", isAdult: true, profileComplete: true };

test("planProfileUpdate completes an unfinished admin from a first name alone", () => {
  const plan = planProfileUpdate(unfinished, { firstName: "K" }, { isAdmin: true });
  assert.equal(plan.data.profileComplete, true);
  assert.equal(plan.data.isAdult, true);
  assert.equal(plan.handleBase, undefined);
});

test("planProfileUpdate leaves the handle alone on a complete profile unless name or company change", () => {
  assert.equal(planProfileUpdate(complete, { avatar: "{}" }, { isAdmin: false }).handleBase, undefined);
  assert.equal(planProfileUpdate(complete, { company: "Acme" }, { isAdmin: false }).handleBase, "priya.acme");
});

test("planProfileUpdate marks a blanked complete profile unfinished", () => {
  const plan = planProfileUpdate(complete, { firstName: "  " }, { isAdmin: false });
  assert.equal(plan.data.profileComplete, false);
  assert.equal(plan.handleBase, undefined);
});

test("planProfileUpdate trims strings", () => {
  const plan = planProfileUpdate(complete, { firstName: " Pri " }, { isAdmin: false });
  assert.equal(plan.data.firstName, "Pri");
});

test("sanitizeProfileWrites nulls a non-string, non-null avatar", async () => {
  const { sanitizeProfileWrites } = await import("./auth.ts");
  const cur = { handle: "a.b", image: null };
  assert.equal(sanitizeProfileWrites({ avatar: { seed: "x", options: { junk: "A".repeat(500) } } }, cur).avatar, null);
  assert.equal(sanitizeProfileWrites({ avatar: [1] }, cur).avatar, null);
  assert.equal(sanitizeProfileWrites({ avatar: 5 }, cur).avatar, null);
  assert.equal(sanitizeProfileWrites({ avatar: null }, cur).avatar, null);
});

test("sanitizeProfileWrites serializes a valid avatar string", async () => {
  const { sanitizeProfileWrites } = await import("./auth.ts");
  const out = sanitizeProfileWrites({ avatar: '{"seed":"s","options":{"hair":["x"],"bad":["y"]}}' }, { handle: "a.b", image: null });
  assert.equal(out.avatar, '{"seed":"s","options":{"hair":["x"]}}');
});

test("sanitizeProfileWrites never lets updateUser change image (the photo route is the only writer)", async () => {
  const { sanitizeProfileWrites } = await import("./auth.ts");
  const cur = { handle: "a.b", image: "https://old.public.blob.vercel-storage.com/avatars/u1-a.webp" };
  const validBlob = "https://abc123.public.blob.vercel-storage.com/avatars/u1-Xy9.webp";
  for (const sent of [validBlob, null, "http://abc.public.blob.vercel-storage.com/x", "https://evil.com/x.png", "javascript:alert(1)", 7, {}]) {
    const out = sanitizeProfileWrites({ image: sent }, cur);
    assert.equal(out.image, cur.image, String(sent));
  }
  // Overwritten, not deleted: Better Auth merges hook output over the incoming data.
  assert.equal("image" in sanitizeProfileWrites({ image: validBlob }, cur), true);
  assert.equal(sanitizeProfileWrites({ image: validBlob }, { handle: "a.b", image: null }).image, null);
  assert.equal("image" in sanitizeProfileWrites({ firstName: "A" }, cur), false);
});

test("sanitizeProfileWrites leaves an undefined image alone, so a Save can't restore a stale photo", async () => {
  // Better Auth's /update-user always passes `image` through, undefined when the body has none;
  // rewriting that to the session's (possibly stale) image would undo a photo saved meanwhile.
  const { sanitizeProfileWrites } = await import("./auth.ts");
  const cur = { handle: "a.b", image: "https://old.public.blob.vercel-storage.com/avatars/u1-a.webp" };
  assert.equal(sanitizeProfileWrites({ firstName: "A", image: undefined }, cur).image, undefined);
});

test("missingProfileFields lists what the profile still needs, in form order", async () => {
  const { missingProfileFields } = await import("./auth.ts");
  const full = { firstName: "Priya", role: "professional", company: "Stripe", isAdult: true };
  assert.deepEqual(missingProfileFields(full, { isAdmin: false }), []);
  assert.deepEqual(
    missingProfileFields({ firstName: " ", role: "", company: "", isAdult: false }, { isAdmin: false }),
    [
      { field: "firstName", need: "your first name" },
      { field: "role", need: "whether you’re a student or working" },
      { field: "company", need: "your company" },
      { field: "isAdult", need: "a tick to confirm you’re 18 or older" },
    ],
  );
  assert.deepEqual(missingProfileFields({ ...full, role: "student", company: "  " }, { isAdmin: false }), [
    { field: "company", need: "your college" },
  ]);
  // The admin only needs a first name.
  assert.deepEqual(missingProfileFields({ firstName: "", role: "", company: "", isAdult: false }, { isAdmin: true }), [
    { field: "firstName", need: "your first name" },
  ]);
});

test("blobStoreHost derives our store's public host from the read-write token", async () => {
  const { blobStoreHost } = await import("./auth.ts");
  assert.equal(blobStoreHost("vercel_blob_rw_AbC123xyz_s3cretTok3n"), "abc123xyz.public.blob.vercel-storage.com");
  for (const bad of [
    undefined,
    "",
    "vercel_blob_rw_",
    "vercel_blob_rw__secret",
    "vercel_blob_rw_store", // no secret part
    "vercel_blob_rw_store_",
    "vercel_blob_client_store_secret",
    "vercel_blob_rw_st.ore_secret",
    "vercel_blob_rw_store_sec ret",
    " vercel_blob_rw_store_secret",
  ]) {
    assert.equal(blobStoreHost(bad), null, String(bad));
  }
});

test("isOwnAvatarUrl matches only that user's avatar blobs on our store", async () => {
  const { isOwnAvatarUrl } = await import("./auth.ts");
  const host = "abc123.public.blob.vercel-storage.com";
  const store = `https://${host}`;
  assert.equal(isOwnAvatarUrl(`${store}/avatars/u1-Xy9AbC.webp`, "u1", host), true);
  assert.equal(isOwnAvatarUrl(`${store}/avatars/u1.webp`, "u1", host), true);
  assert.equal(isOwnAvatarUrl(`${store}/avatars/u1-Xy9AbC.jpg`, "u1", host), true); // JPEG fallback (Safari)
  assert.equal(isOwnAvatarUrl(`https://ABC123.public.blob.vercel-storage.com/avatars/u1.webp`, "u1", host), true);
  for (const bad of [
    `${store}/avatars/u12-Xy9AbC.webp`, // another user whose id starts with "u1"
    `${store}/avatars/u2-Xy9AbC.webp`,
    `${store}/avatars/u1-Xy9AbC.png`,
    `${store}/avatars/u1-Xy9AbC.jpeg`,
    `${store}/other/u1-Xy9AbC.webp`,
    `${store}/avatars/u1-../x.webp`,
    `${store}/avatars/u1-${"a".repeat(512)}.webp`,
    `http://${host}/avatars/u1.webp`,
    `https://${host}:8443/avatars/u1.webp`,
    `https://user@${host}/avatars/u1.webp`,
    "https://otherstore.public.blob.vercel-storage.com/avatars/u1-Xy9AbC.webp", // someone else's Blob store
    `https://x${host}/avatars/u1.webp`,
    `https://${host}.evil.com/avatars/u1.webp`,
    "https://evil.com/avatars/u1-Xy9AbC.webp",
    null,
    7,
  ]) {
    assert.equal(isOwnAvatarUrl(bad, "u1", host), false, String(bad));
  }
});

test("isOwnAvatarUrl accepts nothing when the store is unknown (token missing or malformed)", async () => {
  const { blobStoreHost, isOwnAvatarUrl } = await import("./auth.ts");
  const url = "https://abc123.public.blob.vercel-storage.com/avatars/u1-Xy9AbC.webp";
  assert.equal(isOwnAvatarUrl(url, "u1", null), false);
  assert.equal(isOwnAvatarUrl(url, "u1", blobStoreHost(undefined)), false);
  assert.equal(isOwnAvatarUrl(url, "u1", blobStoreHost("not-a-token")), false);
});
