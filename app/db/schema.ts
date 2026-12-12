import { bigint, boolean, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Better Auth's own tables (plus our additionalFields on `user`), hand-written against its
 * actual Zod schemas (node_modules/@better-auth/core/dist/db/schema/*.d.mts) rather than
 * generated — its own CLI is deprecated and pulls in vulnerable nested dependencies. Column
 * (JS property) names match Better Auth's field names exactly so the Drizzle adapter needs no
 * field-name remapping; only the SQL column names are snake_case.
 */
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  name: text("name").notNull(),
  image: text("image"),
  // Design doc's extra fields (T6):
  firstName: text("first_name").notNull(),
  role: text("role"),
  company: text("company"),
  handle: text("handle").notNull().unique(),
  isAdult: boolean("is_adult").notNull(),
  wantsNewPosts: boolean("wants_new_posts").notNull().default(false),
  // False until the sign-in flow's profile step is done; the comments API refuses unfinished accounts.
  profileComplete: boolean("profile_complete").notNull().default(false),
  // JSON avatar settings (app/lib/avatar.ts); null means the default, seeded by the handle.
  avatar: text("avatar"),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  providerId: text("provider_id").notNull(),
  accountId: text("account_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
});

/**
 * Better Auth's own rate-limit storage (`rateLimit: { storage: "database" }` in auth.server.ts —
 * its default is in-memory, which doesn't survive between serverless invocations). Separate from
 * the likes feature's own rateLimits table below: different shape (key/count/lastRequest, epoch ms).
 */
export const rateLimit = pgTable("rateLimit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** One row per (post, visitor) who has liked it. Toggling is inserting or deleting this row. */
export const likes = pgTable(
  "likes",
  {
    slug: text("slug").notNull(),
    visitorId: text("visitor_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.slug, table.visitorId] })],
);

/**
 * Generic per-key rate limiting (app/lib/likes.ts's checkRateLimit decides allow/deny; this is
 * just where its window state lives). Storage has to be the database, not memory, since the
 * server runs as serverless functions with no state shared between invocations.
 */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
});

/**
 * One row per comment. `parentId` is for Kartikay's one-level replies (T8) — no FK constraint
 * yet, since nothing writes it until then. `deleted` lets a deleted comment that has a reply
 * stay as "comment deleted" (T8) instead of disappearing and orphaning the reply. `userId` is
 * nullable with `onDelete: "set null"`, not cascade: deleting an account (T10) must still be
 * able to leave a "comment deleted" marker behind for a comment that has a reply, and a hard
 * cascade would take the row down with the user instead.
 */
export const comments = pgTable("comments", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull(),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  text: text("text").notNull(),
  parentId: text("parent_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  deleted: boolean("deleted").notNull().default(false),
});

/**
 * One row per (post, subscriber) a new-post email has already gone to (T12) — the ledger that
 * makes a second click on the same post a no-op instead of a resend, and that lets sending
 * resume on a later day once Resend's daily cap is hit mid-post.
 */
export const postEmailSends = pgTable(
  "post_email_sends",
  {
    slug: text("slug").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.slug, table.userId] })],
);

/** The editable fields of a post: what the editor reads and autosaves (the working copy). */
export type PostFields = {
  title: string;
  slug: string;
  description: string;
  /** Markdown. */
  body: string;
  coverUrl: string | null;
  coverAlt: string;
  /** Id from app/data/authors.ts. */
  authorId: string;
  /** Ids from app/data/projects.ts. */
  projectIds: string[];
  /** "YYYY-MM-DD"; null means the date of the first publish. */
  dateOverride: string | null;
};

/**
 * One row per post. The editable fields exist twice: the working copy (`draft`, always present,
 * autosaved) and the live copy (the plain columns readers are served, filled on publish and null
 * until the first one). `slug` ties a post to its likes, comments and email-send rows, so it
 * isn't a foreign key to them; it's just the same string.
 */
export const posts = pgTable("posts", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  /** "draft" | "published" */
  status: text("status").notNull(),
  draft: jsonb("draft").$type<PostFields>().notNull(),
  /** Bumps on every autosave, so a stale second tab can be refused. */
  draftVersion: integer("draft_version").notNull().default(0),
  title: text("title"),
  description: text("description"),
  bodyMarkdown: text("body_markdown"),
  /** Rendered once, at publish. */
  bodyHtml: text("body_html"),
  readingMinutes: integer("reading_minutes"),
  coverUrl: text("cover_url"),
  coverAlt: text("cover_alt"),
  authorId: text("author_id"),
  projectIds: text("project_ids").array(),
  /** "YYYY-MM-DD", the date readers see. */
  date: text("date"),
  /** Set once, on the first publish; locks the slug. */
  firstPublishedAt: timestamp("first_published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
