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
 * a source is credited once rather than on every page. Only utm_* params are kept, and referrers lose
 * their query: query strings can carry secrets (/unsubscribe's signed token) and Umami has no use
 * for them.
 */
export function pageview(
  current: string,
  previous: string | null,
  documentReferrer: string,
  origin: string,
): { url: string; referrer: string } {
  const url = new URL(current, origin);
  const utm = new URLSearchParams([...url.searchParams].filter(([key]) => key.startsWith("utm_")));
  const query = utm.size ? `?${utm}` : "";
  const referrer = previous === null ? withoutQuery(documentReferrer) : origin + new URL(previous, origin).pathname;
  return { url: url.pathname + query, referrer };
}

/** A referrer's origin and path only. Its query can be a secret (our /unsubscribe token) or a search. */
function withoutQuery(referrer: string): string {
  if (!referrer) return "";
  try {
    const url = new URL(referrer);
    return url.origin + url.pathname;
  } catch {
    return "";
  }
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

/**
 * The route a path belongs to, for Speed Insights: /blog/why-x with { slug: "why-x" } is
 * /blog/[slug], so every post's vitals land on one route. Params are matched as whole segments from
 * the right (that's where React Router's params sit), and a splat becomes [...rest].
 */
export function routePattern(pathname: string, params: Record<string, string | undefined>): string {
  let path = pathname;
  let tail = "";
  const splat = params["*"];
  if (splat && path.endsWith(`/${splat}`)) {
    path = path.slice(0, -splat.length - 1);
    tail = "/[...rest]";
  }

  const segments = path.split("/");
  let searchFrom = segments.length - 1;
  for (const name of Object.keys(params).filter((key) => key !== "*").reverse()) {
    const value = params[name];
    for (let i = searchFrom; i > 0; i--) {
      if (value !== undefined && safeDecode(segments[i]) === value) {
        segments[i] = `[${name}]`;
        searchFrom = i - 1;
        break;
      }
    }
  }
  return (segments.join("/") || "/") + tail;
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
