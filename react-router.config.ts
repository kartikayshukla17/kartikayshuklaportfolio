import { readdirSync } from "node:fs";
import type { Config } from "@react-router/dev/config";
import { sentryOnBuildEnd } from "@sentry/react-router/vite";

const postSlugs = readdirSync(new URL("./app/posts/", import.meta.url))
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => file.replace(/\.mdx$/, ""));

export default {
  // A server now exists (the likes API route needs one), but home, /blog and every post
  // stay prerendered to static HTML at build time — only genuinely dynamic routes hit it.
  ssr: true,
  prerender: ["/", "/blog", "/privacy", ...postSlugs.map((slug) => `/blog/${slug}`)],
  // Uploads source maps to Sentry, then deletes them from the build: only when the token is set.
  buildEnd: async (args) => {
    if (process.env.SENTRY_AUTH_TOKEN) await sentryOnBuildEnd(args);
  },
} satisfies Config;
