import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useParams,
} from "react-router";
import { SpeedInsights } from "@vercel/speed-insights/react";

import * as Sentry from "@sentry/react-router";
import { useEffect } from "react";
import type { Route } from "./+types/root";
import { Analytics } from "./components/Analytics";
import { DevAgentation } from "./components/DevAgentation";
import { PixelRipple } from "./components/PixelRipple";
import { routePattern } from "./lib/observability/analytics";
import { UMAMI_SCRIPT_ID } from "./lib/umami";
import "./app.css";

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.ico", sizes: "16x16 32x32 48x48" },
  { rel: "icon", type: "image/png", href: "/icon-192.png", sizes: "192x192" },
  { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
  { rel: "manifest", href: "/site.webmanifest" },
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Figtree:wght@400..700&display=swap",
  },
  { rel: "preload", as: "image", href: "/assets/kartikay-avatar.webp" },
];

/**
 * Runs before first paint: picks the saved or system theme (no flash of the
 * wrong ground) and arms the one-time hero entrance.
 */
/** Analytics (Umami, Speed Insights) count production only; previews and local dev send nothing. */
const isProduction = import.meta.env.VITE_VERCEL_ENV === "production";
const umamiWebsiteId = import.meta.env.VITE_UMAMI_WEBSITE_ID;

const bootScript = `(function(){var d=document.documentElement;try{var s=localStorage.getItem("theme");var dark=s?s==="dark":matchMedia("(prefers-color-scheme: dark)").matches;d.dataset.theme=dark?"dark":"light"}catch(e){d.dataset.theme="light"}d.classList.add("m-enter");document.addEventListener("touchstart",function(){},{passive:true})})();`;

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#f2f2f4" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#0b0b0c" media="(prefers-color-scheme: dark)" />
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
        {isProduction && umamiWebsiteId && (
          // Served from our own domain (vercel.json rewrite + routes/stats.api.send.tsx). Auto-tracking
          // is off: <Analytics /> sends the page views. No cookies.
          <script
            id={UMAMI_SCRIPT_ID}
            defer
            src="/stats/script.js"
            data-website-id={umamiWebsiteId}
            data-host-url="/stats"
            data-auto-track="false"
          />
        )}
        <Meta />
        <Links />
      </head>
      <body>
        {/* First stop on every page: past the masthead to <main id="top">. */}
        <a className="skip-link" href="#top">
          Skip to content
        </a>
        {children}
        {import.meta.env.DEV && <DevAgentation />}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  const location = useLocation();
  const params = useParams();
  return (
    <>
      <Outlet />
      {isProduction && umamiWebsiteId && <Analytics />}
      {isProduction && (
        <SpeedInsights
          route={routePattern(location.pathname, params)}
          // Query strings stay out: /unsubscribe carries a signed token, shares a utm tag.
          beforeSend={(event) => ({ ...event, url: event.url.split("?")[0] })}
        />
      )}
    </>
  );
}

/**
 * A thrown response (a post's 404) reaches the browser through this route's ErrorBoundary, and React
 * Router only hands its headers to the boundary route, so the Cache-Control it carries is forwarded here.
 */
export function headers({ errorHeaders }: Route.HeadersArgs) {
  const cacheControl = errorHeaders?.get("Cache-Control");
  return cacheControl ? { "Cache-Control": cacheControl } : {};
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let heading = "Something broke";
  let details = "The page hit an error. Reload it, or go back to the home page.";
  let stack: string | undefined;

  // A 404 or other thrown response is expected; anything else is a real error worth a report. In an
  // effect, so it runs once in the browser: errors on the server already reach Sentry via handleError.
  // In production React Router replaces a server error with a bare "Unexpected Server Error" before
  // it reaches the browser; the server already reported the real one.
  useEffect(() => {
    if (isRouteErrorResponse(error)) return;
    if (error instanceof Error && error.message === "Unexpected Server Error") return;
    Sentry.captureException(error);
  }, [error]);

  if (isRouteErrorResponse(error)) {
    heading = error.status === 404 ? "Page not found" : `Error ${error.status}`;
    details =
      error.status === 404
        ? "There’s nothing at this address. The portfolio lives on the home page."
        : error.statusText || details;
  } else if (import.meta.env.DEV && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <div className="page">
      <main className="intro error-page" id="top">
        <h1>{heading}</h1>
        <div className="prose">
          <p>{details}</p>
        </div>
        <p className="error-page__action">
          <a className="btn btn--primary" href="/">
            <PixelRipple />
            Go to the home page
          </a>
        </p>
        {stack && (
          <pre className="error-page__stack">
            <code>{stack}</code>
          </pre>
        )}
      </main>
    </div>
  );
}
