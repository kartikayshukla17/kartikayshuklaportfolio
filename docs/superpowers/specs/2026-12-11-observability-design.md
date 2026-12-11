# Observability — design

Settled in a grilling session on 2026-12-11. Plan: `docs/superpowers/plans/2026-12-11-observability.md`.

## Goal

See how many people read each post, where they came from (X, LinkedIn, a copied link, elsewhere), on
what device, and from which country and city; know when something breaks for a reader; watch Core Web
Vitals. For Kartikay alone, at $0 on Vercel Hobby, with no cookies and no consent banner.

## Out of scope

Funnels and product events beyond the two below; uptime monitoring; Sentry tracing; identifying
individual readers or companies (no fingerprinting, no IP-to-company lookups); showing view counts on
the site.

## Tools

| Need | Tool | Where it runs |
|---|---|---|
| Traffic, sources, devices, geo | Umami Cloud, free Hobby plan | Production only |
| Errors | Sentry Developer (free), `@sentry/react-router`, errors only | Production and preview, tagged `environment`; never local dev |
| Web Vitals | Vercel Speed Insights | Production only |

All three are cookieless. Umami's data call and Sentry's envelopes go through this site's own domain
(Umami: `/stats/*`; Sentry: `/monitoring`), so content blockers don't drop them; /privacy says so.

## Analytics

- **Page views and unique visitors per day**, with source, browser, OS, device type, screen, country, city.
- **Source tagging.** Share buttons add `utm_source=x`, `utm_source=linkedin`, `utm_source=copy` to the
  post URL. After the page view is recorded, the page removes every `utm_*` parameter from the address
  bar, so a re-copied URL doesn't carry the tag.
- **Exactly two custom events:**
  - `share` `{ post: <slug>, network: "x" | "linkedin" | "copy" }`, on click (copy: on a successful copy).
  - `read-to-end` `{ post: <slug> }`, once per page view, when the end of the post body scrolls into view.
- **Excluding Kartikay.** Signing in as admin sets Umami's opt-out flag (`localStorage["umami.disabled"]`)
  in that browser. `?notrack` sets it on any browser; `?notrack=off` clears it. Umami filters bots.

## Errors

- Sentry captures unhandled errors in the browser and on the server (`handleError`), plus render errors
  that reach the root `ErrorBoundary`.
- **Privacy:** `sendDefaultPii: false`. The signed-in user's **id only** is attached on the client; never
  email, handle, comment text or IP.
- **Silent client catches are sorted:**
  - *Report:* a 5xx response or an unexpected exception around comment post/edit/delete/remove-photo,
    like, sign-in send/verify, profile save, avatar upload/save/remove, account save/delete,
    email-subscribers, the contact form.
  - *Don't report:* 4xx responses the UI already explains; blocked storage; clipboard denied; aborted
    requests; any failure while `navigator.onLine` is false.
- **Email failures:** every failed send reports with tags `email_provider` (`gmail` | `resend`) and
  `email_kind` (`otp` | `reply` | `new-post` | `new-comment`), then rethrows unchanged.
- Server catches that only `console.error` today (avatar upload token, avatar blob delete) also report.
- One email to Kartikay per **new** issue (Sentry's default alert rule).
- Source maps are uploaded at build when `SENTRY_AUTH_TOKEN` is set, then deleted from the public output.

## Technical decisions made while planning

- **Umami page views are sent by the app, not by Umami's auto-tracking** (`data-auto-track="false"`).
  Auto-tracking listens to `history.replaceState`, so removing the `utm_*` tag would count a second view.
  The app sends one view per route change, with the previous in-site URL as the referrer.
- **Umami's data call goes through a server route, not a `vercel.json` rewrite**, so the reader's IP
  reaches Umami as `x-forwarded-for` for country and city. Umami discards the IP after the lookup. The
  script file itself is a plain rewrite.
- **The Sentry tunnel only forwards envelopes for this site's own DSN**, so it can't be used as an open
  proxy.
- **"Production only"** is decided at build time from `VERCEL_ENV`, exposed to the app as
  `import.meta.env.VITE_VERCEL_ENV`.

## /privacy

A new "What's measured" section names Umami, Speed Insights and Sentry, what each records, that
none uses cookies, that the IP is used for location and not kept, that error reports carry only an
internal account id, and that requests go through the site's own address. The intro stops saying that
reading needs nothing from you without qualification.

## Verification

Unit tests and `npm run typecheck`. No local dev server or build. Kartikay checks live behavior on a
Vercel preview deployment (Sentry) and on production after merge (Umami, Speed Insights).

## Setup Kartikay does

Umami Cloud website (website ID), Sentry project (DSN, org, project, auth token with source map upload
scope), enable Speed Insights in the Vercel project, then set the env vars in Vercel.

## Changes made during the build

- **`sendDefaultPii` no longer exists** in `@sentry/react-router` 11. Its replacement, `dataCollection`
  (`app/lib/observability/sentryOptions.ts`), turns off cookies, headers, query strings, bodies, stack-frame
  variables and automatic user info, and is typed `ExhaustiveDataCollection`, so a Sentry update that adds a
  category fails the typecheck until someone decides on it.
- **Query strings never reach Umami or Speed Insights.** `/unsubscribe?token=…` carries a signed token, so
  page views keep only `utm_*` params and Speed Insights drops the query entirely.
- **Account deletion reports a 5xx.** A wrong code (4xx) is still not reported.
- **Contact-form failures are reported from `home.tsx`'s `clientAction`**, where the send happens, rather
  than from `ContactLetter.tsx`.
- **The best-effort catches in the comments and email-subscribers routes report too**, so database failures
  there aren't silent. Sentry skips an error object it has already sent, so a failed email isn't reported twice.
- **Local Node is 22.17**, below the project's `>=22.22.0`, so `npm test` needs
  `NODE_OPTIONS=--experimental-strip-types` and `react-router typegen` refuses to run. Types were checked
  with `npx tsc` against the route types already generated. The two new routes don't import generated types.
