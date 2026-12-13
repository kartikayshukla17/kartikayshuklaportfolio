/**
 * True unless the request names a different origin than the one it was sent to. A browser puts
 * `Origin` on every cross-site POST/PUT/DELETE, so a foreign (or opaque `null`) origin is refused;
 * no header at all (curl, a same-origin GET, an older browser) passes, as the session cookie
 * still has to be right. Defence in depth on top of SameSite=Lax. The Blob client's `upload()` posts
 * to `/api/admin/uploads` from the page itself, so it carries our own origin.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (origin === null) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}
