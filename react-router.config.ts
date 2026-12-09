import { readdirSync } from "node:fs";
import type { Config } from "@react-router/dev/config";

const postSlugs = readdirSync(new URL("./app/posts/", import.meta.url))
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => file.replace(/\.mdx$/, ""));

export default {
  // A server now exists (the likes API route needs one), but home, /blog and every post
  // stay prerendered to static HTML at build time — only genuinely dynamic routes hit it.
  ssr: true,
  prerender: ["/", "/blog", "/privacy", ...postSlugs.map((slug) => `/blog/${slug}`)],
} satisfies Config;
