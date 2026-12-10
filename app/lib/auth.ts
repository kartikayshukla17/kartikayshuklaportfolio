import { parseAvatarSettings, serializeAvatarSettings } from "./avatar.ts";
/** Lowercase ASCII only; everything else (spaces, symbols, accents) is dropped, not replaced. */
function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** `firstName.company`, e.g. "Priya", "Stripe" -> "priya.stripe". Not yet unique — see uniqueHandle. */
export function buildHandle(firstName: string, company: string): string {
  return `${slug(firstName)}.${slug(company)}`;
}

/** The second `priya.stripe` becomes `priya.stripe2`, matching how many already exist. */
export function uniqueHandle(base: string, existing: readonly string[]): string {
  const taken = new Set(existing);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}

const FREE_MAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "yahoo.com",
  "yahoo.co.in",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
]);

/** "priya@stripe.com" -> "Stripe". Never for free-mail domains; the reader can always change it. */
export function companyFromEmailDomain(email: string): string | undefined {
  const domain = email.split("@")[1]?.toLowerCase();
  if (!domain) return undefined;
  if (FREE_MAIL_DOMAINS.has(domain)) return undefined;

  const labels = domain.split(".");
  const company = labels.length >= 2 ? labels[labels.length - 2] : labels[0];
  return company ? company[0].toUpperCase() + company.slice(1) : undefined;
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email);
}

export function isAdminEmail(email: string, adminEmail: string | undefined): boolean {
  return !!adminEmail && email.toLowerCase() === adminEmail.toLowerCase();
}

export type SignupFields = {
  firstName: string;
  role: string;
  company: string;
  isAdult: boolean;
};

export type SignupFieldError = "firstName" | "role" | "company" | "isAdult";

/**
 * Role and company are skipped for the admin (the sign-up form hides them, and the server
 * overrides them regardless of what's submitted — see the databaseHooks in auth.server.ts).
 */
export function validateSignup(fields: SignupFields, { isAdmin }: { isAdmin: boolean }): SignupFieldError[] {
  const errors: SignupFieldError[] = [];
  if (!fields.firstName.trim()) errors.push("firstName");
  if (!isAdmin) {
    if (!fields.role.trim()) errors.push("role");
    if (!fields.company.trim()) errors.push("company");
  }
  if (!fields.isAdult) errors.push("isAdult");
  return errors;
}

export type ProfileMissing = { field: SignupFieldError; need: string }[];

/**
 * What a profile form still needs, in form order (focus goes to the first), each phrased for
 * describeErrors' "Still needed: …". The same rule as validateSignup, which the server applies.
 */
export function missingProfileFields(fields: SignupFields, { isAdmin }: { isAdmin: boolean }): ProfileMissing {
  const missing: ProfileMissing = [];
  if (!fields.firstName.trim()) missing.push({ field: "firstName", need: "your first name" });
  if (!isAdmin) {
    if (!fields.role.trim()) missing.push({ field: "role", need: "whether you’re a student or working" });
    if (!fields.company.trim())
      missing.push({ field: "company", need: fields.role === "student" ? "your college" : "your company" });
    if (!fields.isAdult) missing.push({ field: "isAdult", need: "a tick to confirm you’re 18 or older" });
  }
  return missing;
}

/** Handle for an account whose profile isn't finished. Always has a dot, so it never matches the admin's. */
export function placeholderHandle(random: string): string {
  return `new.${random}`;
}

export type NewUserPlan = {
  firstName: string;
  role: string | null;
  company: string | null;
  isAdult: boolean;
  handle: string;
  profileComplete: boolean;
  wantsNewPosts: boolean;
  /** Canonical avatar settings JSON, or null when none (or nothing valid) was sent. */
  avatar: string | null;
  /** Always null: PUT /api/users/:id/photo is the only writer of `image` (see isOwnAvatarUrl). */
  image: null;
  /** Set when the profile is complete; the server makes it unique with uniqueHandle. */
  handleBase?: string;
};

/** A valid avatar in canonical form; anything else (not a string, malformed, over 1 KB) is null. */
function newUserAvatar(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // An empty fallback seed: parseAvatarSettings only returns a non-empty seed for valid input.
  const settings = parseAvatarSettings(raw, "");
  return settings.seed ? serializeAvatarSettings(settings) : null;
}

/**
 * What to store for a brand-new account. Anything missing leaves it unfinished (email-first
 * sign-in). Better Auth merges this over the sign-in request's fields, so every field a client
 * could send is decided here: `image` is always null, `avatar` and `wantsNewPosts` are checked.
 */
export function planNewUser(
  input: Partial<SignupFields> & { avatar?: unknown; wantsNewPosts?: unknown },
  { isAdmin, random }: { isAdmin: boolean; random: string },
): NewUserPlan {
  const firstName = (input.firstName ?? "").trim();
  const extras = { wantsNewPosts: input.wantsNewPosts === true, avatar: newUserAvatar(input.avatar), image: null };
  if (isAdmin) {
    return {
      firstName,
      role: null,
      company: null,
      isAdult: true,
      handle: "kartikay",
      profileComplete: firstName !== "",
      ...extras,
    };
  }
  const fields: SignupFields = {
    firstName,
    role: (input.role ?? "").trim(),
    company: (input.company ?? "").trim(),
    isAdult: input.isAdult === true,
  };
  if (validateSignup(fields, { isAdmin }).length > 0) {
    return {
      firstName: "",
      role: null,
      company: null,
      isAdult: false,
      handle: placeholderHandle(random),
      profileComplete: false,
      ...extras,
    };
  }
  return {
    ...fields,
    handle: placeholderHandle(random),
    profileComplete: true,
    ...extras,
    handleBase: buildHandle(fields.firstName, fields.company),
  };
}

export type CurrentProfile = {
  firstName: string;
  role: string | null;
  company: string | null;
  isAdult: boolean;
  profileComplete: boolean;
};

/** Merges a profile update over the stored user. The client can never set `profileComplete`. */
export function planProfileUpdate(
  current: CurrentProfile,
  data: Record<string, unknown>,
  { isAdmin }: { isAdmin: boolean },
): { data: Record<string, unknown>; handleBase?: string } {
  const { profileComplete: _ignored, ...rest } = data;
  for (const key of ["firstName", "role", "company"]) {
    if (typeof rest[key] === "string") rest[key] = (rest[key] as string).trim();
  }
  if (isAdmin) rest.isAdult = true;
  const str = (v: unknown, fallback: string | null) => (typeof v === "string" ? v : (fallback ?? ""));
  const merged: SignupFields = {
    firstName: str(rest.firstName, current.firstName),
    role: str(rest.role, current.role),
    company: str(rest.company, current.company),
    isAdult: typeof rest.isAdult === "boolean" ? rest.isAdult : current.isAdult,
  };
  if (validateSignup(merged, { isAdmin }).length > 0) {
    // A complete profile that is blanked out goes back to unfinished; an unfinished one just stays so.
    return { data: current.profileComplete ? { ...rest, profileComplete: false } : rest };
  }
  const rebuildsHandle = !isAdmin && (!current.profileComplete || "firstName" in rest || "company" in rest);
  return {
    data: { ...rest, profileComplete: true },
    handleBase: rebuildsHandle ? buildHandle(merged.firstName, merged.company) : undefined,
  };
}

/**
 * Our Vercel Blob store's public host, from its read-write token (`vercel_blob_rw_<storeId>_<secret>`):
 * `<storeid>.public.blob.vercel-storage.com`. Null when the token is missing or isn't in that
 * shape, so isOwnAvatarUrl then accepts nothing.
 */
export function blobStoreHost(token: string | undefined): string | null {
  const match = /^vercel_blob_rw_([A-Za-z0-9]+)_(\S+)$/.exec(token ?? "");
  return match ? `${match[1].toLowerCase()}.public.blob.vercel-storage.com` : null;
}

/**
 * A photo URL this user's own upload to our store produced: https on exactly `storeHost` (see
 * blobStoreHost; null accepts nothing), at `avatars/<userId>.webp` (or `.jpg`, the fallback for
 * browsers that can't encode WebP), or that pathname with the random suffix Blob adds
 * (`avatars/<userId>-<suffix>.webp`). Pinning the host matters: Blob enforces the upload's size
 * and type limits only on tokens from our store, so a file in anyone else's store could be
 * anything. The photo routes only store and delete URLs that pass, so one account can never
 * claim, or have deleted, another's photo.
 */
export function isOwnAvatarUrl(value: unknown, userId: string, storeHost: string | null): value is string {
  if (!storeHost || typeof value !== "string" || value.length > 512) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.host !== storeHost || url.username || url.password) return false;
  const prefix = `/avatars/${userId}`;
  if (!url.pathname.startsWith(prefix)) return false;
  return /^(-[A-Za-z0-9]+)?\.(webp|jpg)$/.test(url.pathname.slice(prefix.length));
}

/**
 * Normalises the `avatar` and `image` fields of an update. Non-null avatars are rewritten to
 * canonical settings JSON (anything not a string becomes null). `image` is never changed this
 * way: PUT/DELETE /api/users/:id/photo is its only writer (it checks the URL is the user's own
 * upload), so any value an updateUser call sends is overwritten with the stored one; undefined
 * (not sent) is left as is. Keys are overwritten, never deleted: Better Auth merges hook output
 * over the incoming data.
 */
export function sanitizeProfileWrites(
  data: Record<string, unknown>,
  current: { handle: string; image: string | null },
): Record<string, unknown> {
  const out = { ...data };
  if ("avatar" in out && out.avatar !== null) {
    out.avatar =
      typeof out.avatar === "string"
        ? serializeAvatarSettings(parseAvatarSettings(out.avatar, String(out.handle ?? current.handle)))
        : null;
  }
  // Undefined means "not sent" (/update-user always passes the key): rewriting it to the session's
  // image, which can be stale while a photo upload finishes, would undo that upload.
  if ("image" in out && out.image !== undefined) out.image = current.image ?? null;
  return out;
}
