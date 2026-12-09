import { integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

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
