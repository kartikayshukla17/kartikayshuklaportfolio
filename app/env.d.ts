/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Web3Forms access key for the contact form; optional. */
  readonly VITE_WEB3FORMS_ACCESS_KEY?: string;
  /** Production origin, for absolute URLs (og:image, og:url). Defaults to the Vercel preview URL. */
  readonly VITE_SITE_URL?: string;
  /** Vercel environment this build is for (from VERCEL_ENV, via vite.config.ts `define`). */
  readonly VITE_VERCEL_ENV: "production" | "preview" | "development";
  /** Sentry project DSN; public by design. Without it Sentry sends nothing. */
  readonly VITE_SENTRY_DSN?: string;
  /** Umami Cloud website id. Without it no page views are counted. */
  readonly VITE_UMAMI_WEBSITE_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "*.mdx" {
  import type { ComponentType } from "react";
  const Component: ComponentType;
  export default Component;
}
