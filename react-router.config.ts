import type { Config } from "@react-router/dev/config";
import { sentryOnBuildEnd } from "@sentry/react-router/vite";

export default {
  // Posts live in the database, so home, /blog and every post render on the server and are cached
  // at the CDN by their Cache-Control headers. Only the privacy page is still prerendered.
  ssr: true,
  prerender: ["/privacy"],
  // Uploads source maps to Sentry, then deletes them from the build: only when the token is set.
  buildEnd: async (args) => {
    if (process.env.SENTRY_AUTH_TOKEN) await sentryOnBuildEnd(args);
  },
} satisfies Config;
