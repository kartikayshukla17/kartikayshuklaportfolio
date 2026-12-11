/**
 * The two calls the app makes into Umami's script (served from /stats/script.js; see root.tsx). Both
 * do nothing when the script is missing: blocked, not loaded yet, or not on this build at all
 * (analytics run in production only).
 */

type UmamiPayload = Record<string, unknown>;

declare global {
  interface Window {
    umami?: {
      track(event: string, data?: Record<string, string>): void;
      track(build: (payload: UmamiPayload) => UmamiPayload): void;
    };
  }
}

/** Sends a page view. Auto-tracking is off (see Analytics.tsx), so this is the only way one is counted. */
export function trackPageview(url: string, referrer: string): void {
  if (typeof window === "undefined") return;
  window.umami?.track((payload) => ({ ...payload, url, referrer }));
}

/** The only two custom events: a share button used, and a post read to its end. */
export function trackEvent(
  name: "share" | "read-to-end",
  data: { post: string; network?: "x" | "linkedin" | "copy" },
): void {
  if (typeof window === "undefined") return;
  window.umami?.track(name, data as Record<string, string>);
}
