import * as Sentry from "@sentry/react-router";
import { sentryDataCollection } from "./observability/sentryOptions";

/**
 * Sentry in the browser: errors only, no tracing. Production and preview report, tagged by
 * environment; local dev doesn't. Envelopes go through our own /monitoring (see
 * app/lib/observability/sentryTunnel.ts) so content blockers don't drop them. No IPs, cookies, headers or bodies (sentryDataCollection).
 */
const environment = import.meta.env.VITE_VERCEL_ENV;
Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment,
  enabled: environment === "production" || environment === "preview",
  dataCollection: sentryDataCollection,
  tunnel: "/monitoring",
});

/** Ties later reports to the signed-in account by its internal id only — never email or handle. */
export function setSentryUser(id: string | null): void {
  Sentry.setUser(id ? { id } : null);
}
