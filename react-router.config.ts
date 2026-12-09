import { readdirSync } from "node:fs";
import type { Config } from "@react-router/dev/config";

const postSlugs = readdirSync(new URL("./app/posts/", import.meta.url))
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => file.replace(/\.mdx$/, ""));

export default {
  // No runtime server: every page is rendered to static HTML at build time
  // and hydrates in the browser. Deploy build/client to any static host.
  ssr: false,
  prerender: ["/", "/blog", ...postSlugs.map((slug) => `/blog/${slug}`)],
} satisfies Config;
