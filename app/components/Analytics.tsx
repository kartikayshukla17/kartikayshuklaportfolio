import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { optOutFromSearch, pageview, setAnalyticsOptOut, stripUtm } from "~/lib/observability/analytics";
import { trackPageview } from "~/lib/umami";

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
 * Umami's own auto-tracking is off: it listens to history.replaceState, so removing the utm_* tag
 * below would count every tagged visit twice. Rendered in production only (root.tsx).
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
    trackPageview(view.url, view.referrer);

    // Raw History API, not navigate(): React Router doesn't re-render, so no second view is sent.
    const stripped = stripUtm(window.location.href);
    if (stripped) window.history.replaceState(window.history.state, "", stripped);
    // The next view's referrer: this page as it now reads, without the tag.
    previous.current = window.location.pathname + window.location.search;
  }, [current]);

  return null;
}
