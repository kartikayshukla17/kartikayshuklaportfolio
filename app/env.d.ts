/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Web3Forms access key for the contact form; optional. */
  readonly VITE_WEB3FORMS_ACCESS_KEY?: string;
  /** Production origin, for absolute URLs (og:image, og:url). Defaults to the Vercel preview URL. */
  readonly VITE_SITE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "*.mdx" {
  import type { ComponentType } from "react";
  const Component: ComponentType;
  export default Component;
}
