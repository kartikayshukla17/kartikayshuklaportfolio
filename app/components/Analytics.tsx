import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { optOutFromSearch, pageview, setAnalyticsOptOut, stripUtm } from "~/lib/observability/analytics";
import { trackPageview, whenUmamiReady } from "~/lib/umami";

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Sends one Umami page view per route change, then tidies the address bar.
 *
 * Umami's own auto-tracking is off so the view carries our URL and referrer: only utm_* params, and
 * no referrer query (pageview). The utm tag is removed only after the view is sent, waiting for
 * Umami's script if hydration ran first. Rendered in production only (root.tsx).
 */
export function Analytics() {
  const location = useLocation();
  const previous = useRef<string | null>(null);
  const current = location.pathname + location.search;

  useEffect(() => {
    const optOut = optOutFromSearch(window.location.search);
    if (optOut !== null) setAnalyticsOptOut(optOut, browserStorage());
  }, []);

  useEffect(() => {
    const view = pageview(current, previous.current, document.referrer, window.location.origin);
    previous.current = window.location.pathname;
    // Not cancelled on navigation: the view happened even if the reader has already moved on.
    void whenUmamiReady().then(() => {
      trackPageview(view.url, view.referrer);
      // Raw History API, not navigate(): React Router doesn't re-render, so no second view is sent.
      const stripped = stripUtm(window.location.href);
      if (stripped) window.history.replaceState(window.history.state, "", stripped);
    });
  }, [current]);

  return null;
}
