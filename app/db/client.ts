import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

let cached: ReturnType<typeof drizzle<typeof schema>> | undefined;

/** Lazy, so importing this module never fails — only calling getDb() without DATABASE_URL does. */
export function getDb() {
  if (!cached) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set.");
    cached = drizzle(neon(url), { schema });
  }
  return cached;
}

export type Db = ReturnType<typeof getDb>;
