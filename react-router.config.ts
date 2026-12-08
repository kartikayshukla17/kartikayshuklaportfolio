import type { Config } from "@react-router/dev/config";

export default {
  // No runtime server: the home page is rendered to static HTML at build time
  // and hydrates in the browser. Deploy build/client to any static host.
  ssr: false,
  prerender: ["/"],
} satisfies Config;
