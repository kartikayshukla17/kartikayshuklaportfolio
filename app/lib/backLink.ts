/**
 * Where "Back" should go: the page on this site that linked here, or null when there isn't one
 * (opened from an email, a bookmark, another site, or a reload of this same page).
 */
export function sameSiteReferrer(referrer: string, here: string): string | null {
  if (!referrer) return null;
  let from: URL;
  let to: URL;
  try {
    from = new URL(referrer);
    to = new URL(here);
  } catch {
    return null;
  }
  if (from.origin !== to.origin) return null;
  if (from.pathname === to.pathname) return null;
  return from.pathname + from.search + from.hash;
}
