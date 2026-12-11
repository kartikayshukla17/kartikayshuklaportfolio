/**
 * Umami's data call, served from our own domain so content blockers don't drop it (the script itself
 * is a plain rewrite in vercel.json). A rewrite would hand Umami Vercel's address instead of the
 * reader's, so country and city would be wrong: this passes the reader's IP on for that lookup, which
 * Umami doesn't keep. Nothing else about the request is forwarded beyond the user agent.
 */
export async function action({ request }: { request: Request }) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "";
  const headers = new Headers({ "Content-Type": "application/json" });
  const userAgent = request.headers.get("user-agent");
  if (userAgent) headers.set("User-Agent", userAgent);
  if (ip) {
    headers.set("X-Forwarded-For", ip);
    headers.set("X-Real-IP", ip);
  }

  const upstream = await fetch("https://cloud.umami.is/api/send", {
    method: "POST",
    headers,
    body: await request.text(),
  });
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" },
  });
}
