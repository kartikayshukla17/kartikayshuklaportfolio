import mdx from "@mdx-js/rollup";
import { reactRouter } from "@react-router/dev/vite";
import { sentryReactRouter } from "@sentry/react-router/vite";
import { defineConfig } from "vite";
import remarkFrontmatter from "remark-frontmatter";
import remarkMdxFrontmatter from "remark-mdx-frontmatter";
import { remarkReadingTime } from "./app/lib/remarkReadingTime.ts";

export default defineConfig(async (config) => ({
  plugins: [
    {
      enforce: "pre",
      ...mdx({
        // frontmatter tags the leading --- block as a `yaml` node; readingTime appends a
        // computed field to it; mdxFrontmatter parses the (now augmented) block as YAML,
        // exports it as `frontmatter`, and removes it from the rendered tree.
        remarkPlugins: [remarkFrontmatter, remarkReadingTime, remarkMdxFrontmatter],
      }),
    },
    reactRouter(),
    // Source maps go to Sentry only from a build that has the token (Vercel); local builds skip it.
    ...(process.env.SENTRY_AUTH_TOKEN
      ? await sentryReactRouter(
          {
            org: process.env.SENTRY_ORG,
            project: process.env.SENTRY_PROJECT,
            authToken: process.env.SENTRY_AUTH_TOKEN,
            sourcemaps: { filesToDeleteAfterUpload: ["build/client/**/*.map"] },
          },
          config,
        )
      : []),
  ],
  define: {
    // Which Vercel environment this build is for: production, preview, or development locally.
    // Analytics run only in production; Sentry in production and preview.
    "import.meta.env.VITE_VERCEL_ENV": JSON.stringify(process.env.VERCEL_ENV ?? "development"),
  },
  resolve: {
    tsconfigPaths: true,
  },
}));
