import { sentryEnvelopeUrl } from "~/lib/observability/sentryTunnel";

/**
 * Sentry's tunnel: the browser SDK posts error envelopes here instead of to sentry.io, so content
 * blockers don't drop them. Only envelopes for our own DSN are forwarded, and no client IP headers
 * are passed on.
 */
export async function action({ request }: { request: Request }) {
  const body = await request.text();
  const target = sentryEnvelopeUrl(body, import.meta.env.VITE_SENTRY_DSN ?? "");
  if (!target) return new Response(null, { status: 400 });

  const upstream = await fetch(target, {
    method: "POST",
    headers: { "Content-Type": "application/x-sentry-envelope" },
    body,
  });
  // Pass Sentry's rate-limit answer back, so the browser SDK backs off when told to.
  const headers = new Headers();
  for (const name of ["Retry-After", "X-Sentry-Rate-Limits"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(null, { status: upstream.status, headers });
}
