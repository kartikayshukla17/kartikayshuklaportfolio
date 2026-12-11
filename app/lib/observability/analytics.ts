/** Umami's own opt-out flag: while it's set in a browser, Umami sends nothing from it. */
const OPT_OUT_KEY = "umami.disabled";

/**
 * `href` without its utm_* params (other params and the hash kept), or null if it had none. Run
 * after the page view is sent, so the source is counted once and a re-copied URL doesn't carry it.
 */
export function stripUtm(href: string): string | null {
  const url = new URL(href);
  const keys = [...url.searchParams.keys()].filter((key) => key.startsWith("utm_"));
  if (keys.length === 0) return null;
  for (const key of keys) url.searchParams.delete(key);
  return url.toString();
}

/** `?notrack` or `?notrack=1` opts this browser out, `?notrack=off` back in; null leaves it be. */
export function optOutFromSearch(search: string): boolean | null {
  const params = new URLSearchParams(search);
  if (!params.has("notrack")) return null;
  return params.get("notrack") !== "off";
}

/**
 * The page view to send for `current` (path + search). The first view of a visit keeps the outside
 * referrer (t.co, a search engine); later in-app navigations name the page the reader came from, so
 * a source is credited once rather than on every page.
 */
export function pageview(
  current: string,
  previous: string | null,
  documentReferrer: string,
  origin: string,
): { url: string; referrer: string } {
  return { url: current, referrer: previous === null ? documentReferrer : origin + previous };
}

/** Sets or clears Umami's opt-out flag. Never throws: blocked storage just means it isn't remembered. */
export function setAnalyticsOptOut(on: boolean, storage: Pick<Storage, "setItem" | "removeItem"> | null): void {
  try {
    if (on) storage?.setItem(OPT_OUT_KEY, "1");
    else storage?.removeItem(OPT_OUT_KEY);
  } catch {
    // Private mode or storage off: nothing to remember it in.
  }
}
