/**
 * The calls the app makes into Umami's script (served from /stats/script.js; see root.tsx). They do
 * nothing when the script is missing: blocked, failed, or not on this build at all (analytics run
 * in production only).
 */

type UmamiPayload = Record<string, unknown>;

declare global {
  interface Window {
    umami?: { track(build: (payload: UmamiPayload) => UmamiPayload): void };
  }
}

/** The id root.tsx gives Umami's <script>, so whenUmamiReady can wait for it. */
export const UMAMI_SCRIPT_ID = "umami-script";

/**
 * Resolves true once Umami's script has run, false if it failed, is absent, or takes longer than
 * `timeoutMs`. Needed because React Router's hydration script is `type="module" async`: it can run
 * before Umami's deferred script, and a view sent then would be lost.
 */
export function whenUmamiReady(timeoutMs = 5000): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.umami) return Promise.resolve(true);
  const script = document.getElementById(UMAMI_SCRIPT_ID);
  if (!script) return Promise.resolve(false);
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      script.removeEventListener("load", done);
      script.removeEventListener("error", done);
      resolve(!!window.umami);
    };
    const timer = setTimeout(done, timeoutMs);
    script.addEventListener("load", done);
    script.addEventListener("error", done);
  });
}

/** Sends a page view. Auto-tracking is off (see Analytics.tsx), so this is the only way one is counted. */
export function trackPageview(url: string, referrer: string): void {
  if (typeof window === "undefined") return;
  window.umami?.track((payload) => ({ ...payload, url, referrer }));
}

/**
 * The only two custom events: a share button used, and a post read to its end. The URL is set
 * explicitly: with auto-tracking off, Umami would otherwise report the landing URL, utm tag included.
 */
export function trackEvent(
  name: "share" | "read-to-end",
  data: { post: string; network?: "x" | "linkedin" | "copy" },
): void {
  if (typeof window === "undefined") return;
  window.umami?.track((payload) => ({ ...payload, url: window.location.pathname, name, data }));
}
