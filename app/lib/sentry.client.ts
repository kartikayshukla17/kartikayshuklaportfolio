import * as Sentry from "@sentry/react-router";
import { shouldReport } from "./observability/failure";
import { redactEmails, sentryDataCollection } from "./observability/sentryOptions";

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
  beforeSend: redactEmails,
});

/** Ties later reports to the signed-in account by its internal id only — never email or handle. */
export function setSentryUser(id: string | null): void {
  Sentry.setUser(id ? { id } : null);
}

/**
 * For a failure the UI already handled: reports it, tagged with the feature `area`, only when it's
 * ours to fix (a 5xx or an unexpected exception while online; see shouldReport).
 */
export function reportFailure(area: string, err: unknown): void {
  if (shouldReport(err, typeof navigator === "undefined" ? true : navigator.onLine)) {
    Sentry.captureException(err, { tags: { area } });
  }
}
