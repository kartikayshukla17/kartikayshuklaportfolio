/**
 * Where /monitoring should forward a Sentry envelope, or null to refuse it.
 *
 * The browser SDK posts envelopes to our own /monitoring (so content blockers don't drop them); the
 * first line of each is a JSON header naming the DSN it was meant for. Forwarding only envelopes for
 * our own DSN (same ingest host, same project) keeps the route from being an open proxy into Sentry.
 */
export function sentryEnvelopeUrl(body: string, allowedDsn: string): string | null {
  const allowed = parseDsn(allowedDsn);
  if (!allowed) return null;

  let header: unknown;
  try {
    header = JSON.parse(body.slice(0, body.indexOf("\n") === -1 ? body.length : body.indexOf("\n")));
  } catch {
    return null;
  }
  const dsn = header && typeof header === "object" && "dsn" in header ? header.dsn : undefined;
  const target = typeof dsn === "string" ? parseDsn(dsn) : null;
  if (!target || target.host !== allowed.host || target.project !== allowed.project) return null;

  return `https://${target.host}/api/${target.project}/envelope/`;
}

function parseDsn(dsn: string): { host: string; project: string } | null {
  try {
    const url = new URL(dsn);
    const project = url.pathname.replace(/^\/+|\/+$/g, "");
    if (url.protocol !== "https:" || !/^\d+$/.test(project)) return null;
    return { host: url.host, project };
  } catch {
    return null;
  }
}
