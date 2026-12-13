import { reactRouter } from "@react-router/dev/vite";
import { sentryReactRouter } from "@sentry/react-router/vite";
import { defineConfig } from "vite";

export default defineConfig(async (config) => ({
  plugins: [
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
  optimizeDeps: {
    // The editor's Markdown preview pulls these into the browser only on /admin/posts/:id. Left
    // to discovery, Vite re-bundles deps mid-session and the open page ends up with two copies
    // of React ("Cannot read properties of null (reading 'useRef')"). Bundle them up front.
    include: [
      "unified",
      "remark-parse",
      "remark-rehype",
      "rehype-sanitize",
      "rehype-stringify",
      "unist-util-visit",
      "@vercel/blob/client",
      "better-auth/react",
    ],
  },
}));
