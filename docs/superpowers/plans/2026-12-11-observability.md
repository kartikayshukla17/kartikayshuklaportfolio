# Observability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire Umami (traffic), Sentry (errors) and Vercel Speed Insights (Web Vitals) into the site, cookieless and at $0.

**Architecture:** Pure, node-testable helpers live in `app/lib/observability/` and import nothing but each other (relative `.ts` paths, like the rest of `app/lib`). Thin browser/server adapters (`sentry.client.ts`, `umami.ts`, the two proxy routes, entry files) call them. Page views are sent by an `<Analytics />` component on route change; Umami's own auto-tracking is off.

**Tech Stack:** React Router 8 (framework mode, SSR + prerender) on Vercel, `@sentry/react-router` 11, Umami Cloud, `@vercel/speed-insights`, `node --test` with type stripping.

**Spec:** `docs/superpowers/specs/2026-12-11-observability-design.md`

## Global Constraints

- Never run `npm run dev`, `npm run build`, `vite`, `react-router dev|build` or any preview server (user's standing rule). Verify with `npm test` and `npm run typecheck` only.
- Start only after the current `blog` changes are committed; work on a new branch `observability` off `blog`.
- Modules under `app/lib/observability/` must not import `~/…`, React, Sentry or any package: `npm test` runs them directly in Node.
- No cookies anywhere. Sentry `sendDefaultPii: false`; attach `{ id }` only, never email, handle, comment text or IP.
- Umami and Speed Insights render only when `import.meta.env.VITE_VERCEL_ENV === "production"`. Sentry is enabled only when it is `"production"` or `"preview"`.
- Event names and props exactly: `share` `{ post, network: "x" | "linkedin" | "copy" }`; `read-to-end` `{ post }`. No other custom events.
- Share tag: `utm_source=x | linkedin | copy`.
- Opt-out key: `localStorage["umami.disabled"] = "1"`.
- Proxy paths: `/stats/script.js` (rewrite), `/stats/api/send` (server route), `/monitoring` (Sentry tunnel route).
- UI icons: `@pikaicons/react` only (none are expected to be needed).
- Env vars: `VITE_UMAMI_WEBSITE_ID`, `VITE_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`; `VERCEL_ENV` comes from Vercel.

## Review Focus

1. **A reader lands with `?utm_source=x`, then clicks to another page.** The first view must carry the tag; the second must not, and its referrer must be the first page, not `t.co`. → `pageview` tests in Task 4.
2. **Umami's script is blocked or hasn't loaded.** Tracking calls must do nothing, never throw. → `trackEvent`/`trackPageview` no-window test in Task 4.
3. **Storage is blocked** (Safari private mode, cookies off) when the admin signs in or `?notrack` is used. Must not throw. → `setAnalyticsOptOut` throwing-storage test in Task 4.
4. **Someone posts an envelope for a different Sentry DSN to `/monitoring`.** Must be refused, not forwarded. → `sentryEnvelopeUrl` tests in Task 1.
5. **An email send fails.** It must reach Sentry once and the original error must still propagate, so better-auth and the comment route behave exactly as before. → `captureAndRethrow` tests in Task 3.

---

### Task 1: Sentry foundation and tunnel

**Files:**
- Create: `app/lib/observability/sentryTunnel.ts`, `app/lib/observability/sentryTunnel.test.ts`
- Create: `app/entry.client.tsx`, `app/entry.server.tsx` (via `npx react-router reveal`, then edited)
- Create: `app/lib/sentry.client.ts`
- Create: `app/routes/monitoring.tsx`
- Modify: `app/routes.ts`, `app/root.tsx` (ErrorBoundary), `vite.config.ts`, `react-router.config.ts`, `app/env.d.ts`, `.env.example`, `package.json`

**Interfaces:**
- Produces: `sentryEnvelopeUrl(body: string, allowedDsn: string): string | null`
- Produces: `app/lib/sentry.client.ts` exports `setSentryUser(id: string | null): void` (calls `Sentry.setUser(id ? { id } : null)`)
- Produces: `import.meta.env.VITE_VERCEL_ENV: "production" | "preview" | "development"` and `import.meta.env.VITE_SENTRY_DSN?: string`, typed in `app/env.d.ts`

- [ ] **Step 1: Write the failing tests** in `sentryTunnel.test.ts`. The envelope body's first line is JSON with a `dsn` field.

```ts
const DSN = "https://abc123@o42.ingest.us.sentry.io/4507";
const envelope = (dsn: string) => `${JSON.stringify({ dsn, event_id: "e1" })}\n{"type":"event"}\n{}`;

test("our own DSN forwards to its project's envelope endpoint", () => {
  assert.equal(sentryEnvelopeUrl(envelope(DSN), DSN), "https://o42.ingest.us.sentry.io/api/4507/envelope/");
});
test("another DSN is refused", () => {
  assert.equal(sentryEnvelopeUrl(envelope("https://abc123@o99.ingest.us.sentry.io/4507"), DSN), null);
  assert.equal(sentryEnvelopeUrl(envelope("https://abc123@o42.ingest.us.sentry.io/9999"), DSN), null);
});
test("a malformed header or missing DSN is refused", () => {
  assert.equal(sentryEnvelopeUrl("not json\n{}", DSN), null);
  assert.equal(sentryEnvelopeUrl(`{"event_id":"e1"}\n{}`, DSN), null);
  assert.equal(sentryEnvelopeUrl(envelope(DSN), ""), null);
});
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL, module not found.

- [ ] **Step 3: Implement `sentryEnvelopeUrl`.** Compare host and the project id (DSN pathname without `/`) of the header DSN with `allowedDsn`; any parse failure returns `null`.

- [ ] **Step 4: Run `npm test`.** Expected: PASS.

- [ ] **Step 5: Install and expose env.** `npm i @sentry/react-router` (pin the installed 11.x). In `vite.config.ts`, switch to `defineConfig((config) => …)`, add `define: { "import.meta.env.VITE_VERCEL_ENV": JSON.stringify(process.env.VERCEL_ENV ?? "development") }`, and add `sentryReactRouter({ org: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT, authToken: process.env.SENTRY_AUTH_TOKEN, sourcemaps: { filesToDeleteAfterUpload: ["build/client/**/*.map"] } }, config)` only when `process.env.SENTRY_AUTH_TOKEN` is set. In `react-router.config.ts`, add `buildEnd` calling `sentryOnBuildEnd` (same condition). Follow the installed package's README for exact option names. Type both env vars in `app/env.d.ts`. Add the five env vars to `.env.example` with one comment line each in the file's existing voice.

- [ ] **Step 6: Reveal entries and init.** Run `npx react-router reveal entry.client` and `npx react-router reveal entry.server` (file generation only, no server). In `app/lib/sentry.client.ts`, call `Sentry.init({ dsn: import.meta.env.VITE_SENTRY_DSN, environment: import.meta.env.VITE_VERCEL_ENV, enabled: env is "production" or "preview", sendDefaultPii: false, tunnel: "/monitoring" })` with no tracing integrations. Import it first in `entry.client.tsx`. In `entry.server.tsx`, call the same `Sentry.init` (server side: `environment: process.env.VERCEL_ENV`, no tunnel) at module top, wrap the default export with `Sentry.wrapSentryHandleRequest`, and export `handleError = Sentry.createSentryHandleError({ logErrors: true })`. If those exact helpers aren't exported by the installed version, use the equivalents its README names.

- [ ] **Step 7: ErrorBoundary.** In `app/root.tsx`'s `ErrorBoundary`, call `Sentry.captureException(error)` when `!isRouteErrorResponse(error)`. Copy and layout stay unchanged.

- [ ] **Step 8: Tunnel route.** Add `route("monitoring", "routes/monitoring.tsx")`. Its `action` reads `request.text()`, gets the target from `sentryEnvelopeUrl(body, import.meta.env.VITE_SENTRY_DSN ?? "")`, returns `400` when null, otherwise POSTs the body with `Content-Type: application/x-sentry-envelope` and returns the upstream status with an empty body. Do not forward client IP headers.

- [ ] **Step 9: Verify.** Run `npm test && npm run typecheck`. Expected: both pass.

- [ ] **Step 10: Commit.** `git add -A app/lib/observability app/entry.* app/lib/sentry.client.ts app/routes/monitoring.tsx app/routes.ts app/root.tsx vite.config.ts react-router.config.ts app/env.d.ts .env.example package.json package-lock.json && git commit -m "Observability: Sentry for browser and server, tunnelled through /monitoring"`

---

### Task 2: Report real client failures, ignore expected ones

**Files:**
- Create: `app/lib/observability/failure.ts`, `app/lib/observability/failure.test.ts`
- Modify: `app/lib/sentry.client.ts`
- Modify: `app/components/Comments.tsx`, `LikeButton.tsx`, `SignInFlow.tsx`, `AvatarPicker.tsx`, `EmailSubscribersButton.tsx`, `ContactLetter.tsx`, `app/routes/account.tsx`, `app/lib/signInFlow.ts`

**Interfaces:**
- Consumes: Task 1's `app/lib/sentry.client.ts`
- Produces: `class HttpError extends Error { readonly status: number; constructor(status: number, label: string) }`
- Produces: `shouldReport(err: unknown, online: boolean): boolean`
- Produces: `reportFailure(area: string, err: unknown): void` in `app/lib/sentry.client.ts`. Calls `shouldReport(err, navigator.onLine)` and, if true, `Sentry.captureException(err, { tags: { area } })`.

- [ ] **Step 1: Write the failing tests** in `failure.test.ts`:

```ts
test("5xx is reported, 4xx is not", () => {
  assert.equal(shouldReport(new HttpError(500, "like"), true), true);
  assert.equal(shouldReport(new HttpError(503, "like"), true), true);
  assert.equal(shouldReport(new HttpError(400, "like"), true), false);
  assert.equal(shouldReport(new HttpError(429, "like"), true), false);
});
test("better-auth error objects are judged by their status", () => {
  assert.equal(shouldReport({ status: 500, message: "x" }, true), true);
  assert.equal(shouldReport({ status: 401, message: "x" }, true), false);
});
test("nothing is reported while offline", () => {
  assert.equal(shouldReport(new TypeError("Failed to fetch"), false), false);
  assert.equal(shouldReport(new HttpError(500, "like"), false), false);
});
test("aborted requests are not reported", () => {
  assert.equal(shouldReport(new DOMException("x", "AbortError"), true), false);
});
test("unexpected exceptions online are reported", () => {
  assert.equal(shouldReport(new TypeError("Failed to fetch"), true), true);
  assert.equal(shouldReport(new Error("boom"), true), true);
});
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement `HttpError` and `shouldReport`** in `failure.ts`, and `reportFailure` in `sentry.client.ts`.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.

- [ ] **Step 5: Apply at each catch site.** Replace `throw new Error(\`… failed: ${res.status}\`)` with `throw new HttpError(res.status, "<label>")`. In each listed `catch`, add `reportFailure("<area>", err)` (bind the error). Where a `!res.ok` or better-auth `{ error }` branch handles failure without throwing, add `reportFailure(area, new HttpError(res.status, label))` or `reportFailure(area, error)` in its generic branch. Leave user-facing copy and control flow as they are.

| File | Sites | `area` |
|---|---|---|
| `Comments.tsx` | load (~150), post (~253, generic branch only, not 401/403/429), edit (~291), delete (~318), remove photo (~336) | `comments` |
| `signInFlow.ts` `postAfterSignIn` | non-OK, non-429 result; thrown fetch. It's node-tested, so add an optional `report?: (err: unknown) => void` parameter. `Comments.tsx` passes `(e) => reportFailure("comments", e)`; existing tests stay green. | `comments` |
| `LikeButton.tsx` | initial load `.catch` and `toggle` catch | `likes` |
| `SignInFlow.tsx` | `requestCode` (~188), verify (~269), profile save (~334); also each `{ error }` branch | `sign-in` |
| `AvatarPicker.tsx` | upload (outer try), photo save (~131), remove (~148). Skip the inner `toAvatarImage` catch: "not an image" is a user error. | `avatar` |
| `account.tsx` | profile save (~152, plus `{ error: err }`), `sendCode` (~301), `confirmDelete` (~325; `!res.ok` there is a wrong code, so don't report it) | `account` |
| `EmailSubscribersButton.tsx` | `!res.ok` branch and catch | `email-subscribers` |
| `ContactLetter.tsx` | when the send result is `{ status: "failed" }`: `reportFailure("contact", new Error("contact send failed"))` | `contact` |

Not touched: `commentDraft.ts`, `ThemeToggle.tsx`, `backLink.ts`, `avatar.ts`, `avatarImage.ts`, `ShareLinks.tsx` / `Email.tsx` clipboard catches, the `SignInFlow` avatar-serialize catch, and the other `ContactLetter` storage catches.

- [ ] **Step 6: Attach the user id.** Where `Comments.tsx` and `account.tsx` read the session, add an effect calling `setSentryUser(session?.user?.id ?? null)`.

- [ ] **Step 7: Verify.** Run `npm test && npm run typecheck`. Expected: both pass. Then run `grep -rn "catch {" app/components app/routes app/lib | grep -v test` and confirm every remaining hit is one of the "Not touched" sites.

- [ ] **Step 8: Commit.** `git commit -am "Observability: report 5xx and unexpected client failures; skip 4xx, offline, aborts"` (also `git add` the new files).

---

### Task 3: Make server failures loud

**Files:**
- Modify: `app/lib/observability/failure.ts`, `failure.test.ts`
- Modify: `app/lib/email.server.ts`, `app/routes/api.avatar.upload.tsx`, `app/lib/userPhoto.server.ts`

**Interfaces:**
- Produces: `captureAndRethrow<T>(run: () => Promise<T>, tags: Record<string, string>, capture: (err: unknown, tags: Record<string, string>) => void): Promise<T>`
- Produces: `type EmailKind = "otp" | "reply" | "new-post" | "new-comment"` in `email.server.ts`

- [ ] **Step 1: Write the failing tests:**

```ts
test("captureAndRethrow passes the value through and captures nothing on success", async () => {
  const seen: unknown[] = [];
  assert.equal(await captureAndRethrow(async () => 7, { a: "b" }, (e) => seen.push(e)), 7);
  assert.equal(seen.length, 0);
});
test("captureAndRethrow captures once with tags and rethrows the same error", async () => {
  const boom = new Error("smtp down");
  const seen: [unknown, Record<string, string>][] = [];
  await assert.rejects(
    captureAndRethrow(() => Promise.reject(boom), { email_kind: "otp" }, (e, t) => seen.push([e, t])),
    (e) => e === boom,
  );
  assert.deepEqual(seen, [[boom, { email_kind: "otp" }]]);
});
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `captureAndRethrow`.**
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Use it in `email.server.ts`.** `sendMail(mail, kind: EmailKind)` wraps its body in `captureAndRethrow(…, { area: "email", email_provider: getGmail() ? "gmail" : "resend", email_kind: kind }, (e, tags) => Sentry.captureException(e, { tags }))`. Each of the four senders passes its kind. A missing-config throw is reported too.
- [ ] **Step 6: Server catches.** In `api.avatar.upload.tsx`'s catch (non-`UploadRefused` path) and `userPhoto.server.ts`'s catch, add `Sentry.captureException(err, { tags: { area: "avatar" } })` next to the existing `console.error`.
- [ ] **Step 7: Verify.** Run `npm test && npm run typecheck`. Expected: both pass.
- [ ] **Step 8: Commit.** `git commit -am "Observability: email and avatar server failures reach Sentry"`

---

### Task 4: Umami page views, opt-out, utm cleanup

**Files:**
- Create: `app/lib/observability/analytics.ts`, `app/lib/observability/analytics.test.ts`
- Create: `app/lib/umami.ts`, `app/components/Analytics.tsx`, `app/routes/stats.api.send.tsx`
- Modify: `app/routes.ts`, `app/root.tsx`, `vercel.json`, `app/env.d.ts`, `app/components/Comments.tsx`

**Interfaces:**
- Produces, in `analytics.ts`:
  - `stripUtm(href: string): string | null`: the href without any `utm_*` params (other params and the hash kept), or `null` if it had none
  - `optOutFromSearch(search: string): boolean | null`: `?notrack` or `?notrack=1` → `true`, `?notrack=off` → `false`, otherwise `null`
  - `pageview(current: string, previous: string | null, documentReferrer: string, origin: string): { url: string; referrer: string }`. `current` is path+search; the first view (`previous === null`) uses `documentReferrer`, later views use `origin + previous`.
  - `setAnalyticsOptOut(on: boolean, storage: Pick<Storage, "setItem" | "removeItem"> | null): void`. Never throws.
- Produces, in `umami.ts`: `trackPageview(url: string, referrer: string): void`, `trackEvent(name: "share" | "read-to-end", data: { post: string; network?: "x" | "linkedin" | "copy" }): void`. Both are no-ops when `window` or `window.umami` is missing.

- [ ] **Step 1: Write the failing tests** in `analytics.test.ts`:

```ts
test("stripUtm drops only utm params and keeps the rest", () => {
  assert.equal(stripUtm("https://s.dev/blog/a?utm_source=x&utm_medium=social&a=1#h"), "https://s.dev/blog/a?a=1#h");
  assert.equal(stripUtm("https://s.dev/blog/a?utm_source=copy"), "https://s.dev/blog/a");
  assert.equal(stripUtm("https://s.dev/blog/a?a=1"), null);
});
test("notrack toggles", () => {
  assert.equal(optOutFromSearch("?notrack"), true);
  assert.equal(optOutFromSearch("?notrack=1"), true);
  assert.equal(optOutFromSearch("?notrack=off"), false);
  assert.equal(optOutFromSearch("?a=1"), null);
});
test("first view keeps its utm and the outside referrer; the next uses the previous page", () => {
  assert.deepEqual(pageview("/blog/a?utm_source=x", null, "https://t.co/xyz", "https://s.dev"), { url: "/blog/a?utm_source=x", referrer: "https://t.co/xyz" });
  assert.deepEqual(pageview("/blog", "/blog/a", "https://t.co/xyz", "https://s.dev"), { url: "/blog", referrer: "https://s.dev/blog/a" });
});
test("opt-out survives blocked storage", () => {
  const throwing = { setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
  assert.doesNotThrow(() => setAnalyticsOptOut(true, throwing));
  assert.doesNotThrow(() => setAnalyticsOptOut(false, null));
});
test("tracking is a no-op without Umami", async () => {
  const { trackEvent, trackPageview } = await import("../umami.ts");
  assert.doesNotThrow(() => trackEvent("share", { post: "a", network: "x" }));
  assert.doesNotThrow(() => trackPageview("/", ""));
});
```

(`umami.ts` must import nothing beyond relative `.ts` files, so it can load in Node.)

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `analytics.ts` and `umami.ts`.** `trackPageview` calls `window.umami.track((p) => ({ ...p, url, referrer }))`; `trackEvent` calls `window.umami.track(name, data)`. Declare `window.umami` in `umami.ts` via `declare global`.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.

- [ ] **Step 5: Proxy.** In `vercel.json`, add `"rewrites": [{ "source": "/stats/script.js", "destination": "https://cloud.umami.is/script.js" }]`. Add `route("stats/api/send", "routes/stats.api.send.tsx")`. Its `action` POSTs the request body to `https://cloud.umami.is/api/send`, forwarding `content-type` and `user-agent`, setting both `x-forwarded-for` and `x-real-ip` to the first address of the incoming `x-forwarded-for`, and returns the upstream status and body.

- [ ] **Step 6: Script and tracker.** In `root.tsx` `Layout`, when `VITE_VERCEL_ENV === "production"` and `VITE_UMAMI_WEBSITE_ID` is set, render in `<head>` `<script defer src="/stats/script.js" data-website-id={id} data-host-url="/stats" data-auto-track="false" />`, and render `<Analytics />` in `App`. Declare `VITE_UMAMI_WEBSITE_ID?: string` in `env.d.ts`. `Analytics` does three things:
  - On mount, apply `optOutFromSearch(location.search)` via `setAnalyticsOptOut` (pass `localStorage` behind a try).
  - On every `pathname + search` change, call `trackPageview(...pageview(...))` with a ref holding the previous path.
  - After tracking, if `stripUtm(location.href)` is non-null, call `history.replaceState(history.state, "", stripped)`. Use the raw History API, not `navigate`, so React Router doesn't re-render and send a second view.

- [ ] **Step 7: Admin opt-out.** In `Comments.tsx`, where `isAdmin` is computed, add an effect: when `isAdmin`, `setAnalyticsOptOut(true, safeStorage())` (that file already has `safeStorage`).

- [ ] **Step 8: Verify.** Run `npm test && npm run typecheck`. Expected: both pass.
- [ ] **Step 9: Commit.** `git commit -am "Observability: Umami page views via /stats, utm cleanup, admin and ?notrack opt-out"` (also `git add` the new files).

---

### Task 5: Tag shares, count shares and reads

**Files:**
- Modify: `app/lib/share.ts`, `app/lib/share.test.ts`, `app/components/ShareLinks.tsx`, `app/routes/blog.$slug.tsx`

**Interfaces:**
- Consumes: `trackEvent` from Task 4
- Produces: `shareLinks(url: string, title: string): { x: string; linkedin: string; copy: string }`. Each embeds `url` with `utm_source` set to its network (added with `URL.searchParams.set`, so existing params stay).
- Produces: `ShareLinks` props become `{ url: string; title: string; slug: string }`

- [ ] **Step 1: Update tests** in `share.test.ts`. The existing X test expects `url` param `https://example.com/blog/a-post?utm_source=x`. The LinkedIn test expects text `"Why 40%?\n\nhttps://example.com/blog/a-post?ref=1&utm_source=linkedin"`. Add:

```ts
test("copy link is tagged copy", () => {
  assert.equal(shareLinks("https://example.com/blog/a-post", "t").copy, "https://example.com/blog/a-post?utm_source=copy");
});
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL on the three share tests.
- [ ] **Step 3: Implement** the tagged URLs in `shareLinks`, and update its doc comment to say why the tag exists (LinkedIn's app and pasted links arrive with no referrer).
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Wire events.**
  - `ShareLinks`: X and LinkedIn `onClick` → `trackEvent("share", { post: slug, network })`. `copy()` writes `links.copy` and, only on success, tracks `network: "copy"`.
  - `blog.$slug.tsx`: pass `slug={post.slug}`. Place an empty `<div ref={endRef} aria-hidden="true" />` immediately after the rendered MDX body. An effect keyed on `post.slug` creates an `IntersectionObserver` that, on the first intersection, calls `trackEvent("read-to-end", { post: post.slug })` and disconnects.
- [ ] **Step 6: Verify.** Run `npm test && npm run typecheck`. Expected: both pass.
- [ ] **Step 7: Commit.** `git commit -am "Observability: tag share links by network; count shares and reads to the end"`

---

### Task 6: Speed Insights

**Files:**
- Modify: `app/lib/observability/analytics.ts`, `analytics.test.ts`, `app/root.tsx`, `package.json`

**Interfaces:**
- Produces: `routePattern(pathname: string, params: Record<string, string | undefined>): string`. Replaces each param value's path segment with `[name]`; the splat `*` becomes `[...rest]`.

- [ ] **Step 1: Write the failing test:**

```ts
test("routePattern groups posts under one route", () => {
  assert.equal(routePattern("/blog/why-x", { slug: "why-x" }), "/blog/[slug]");
  assert.equal(routePattern("/blog", {}), "/blog");
  assert.equal(routePattern("/", {}), "/");
});
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `routePattern`.** Match whole path segments, so a slug that also appears elsewhere in the path doesn't get replaced twice.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Render.** `npm i @vercel/speed-insights`. In `App` (`root.tsx`), when `VITE_VERCEL_ENV === "production"`, render `<SpeedInsights route={routePattern(location.pathname, params)} />` from `@vercel/speed-insights/react`, using `useLocation` and `useParams`.
- [ ] **Step 6: Verify.** Run `npm test && npm run typecheck`. Expected: both pass.
- [ ] **Step 7: Commit.** `git commit -am "Observability: Speed Insights per route"`

---

### Task 7: /privacy

**Files:**
- Modify: `app/routes/privacy.tsx`

- [ ] **Step 1: Intro.** Replace the first paragraph's second sentence with: `Reading posts and liking them needs nothing from you — a like is just a random id in a cookie, not tied to any account. Reading does send anonymous counts, described under “What's measured”.`

- [ ] **Step 2: New section** before `<h2>Questions</h2>`, exact copy:

```tsx
<h2>What's measured</h2>
<p>Three services help Kartikay see how the site is doing. None of them sets a cookie or follows you to other sites.</p>
<ul>
  <li>Umami counts page views. For each view it records the page, the site that sent you there, your browser, operating system, device type and screen size, and the country and city your IP address points to. The IP address is used for that lookup and not kept. Views on the same day count as one visitor through a code that changes every day, so nothing links your visits across days or to your account. It also counts when someone uses a share button and when someone reaches the end of a post.</li>
  <li>Vercel Speed Insights measures how quickly pages load and respond, with nothing tied to you.</li>
  <li>Sentry receives a report when something on the site breaks, so it can be fixed. If you're signed in, the report includes your account's internal id — never your email, handle, comment text or IP address.</li>
</ul>
<p>These requests go through this site's own address rather than straight to each service, so content blockers don't drop them.</p>
```

- [ ] **Step 3: Verify.** Run `npm run typecheck`. Expected: pass.
- [ ] **Step 4: Commit.** `git commit -am "Privacy: say what's measured and by whom"`

---

### Task 8: Live check (Kartikay)

No code. Hand Kartikay this checklist after merging to a preview deployment:

- [ ] Set the env vars in Vercel (Production and Preview): `VITE_UMAMI_WEBSITE_ID`, `VITE_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`. Enable Speed Insights in the Vercel project.
- [ ] **Preview:** open `/blog/does-not-exist` and confirm Sentry gets nothing (a 404 is expected, not an error).
- [ ] **Preview:** in DevTools → Network, block `/api/posts/*/like`, then click like while online. An issue appears in Sentry under `environment: preview`, tag `area: likes`, with a readable stack trace (source maps worked) and no IP. You get an email for it (Sentry's default new-issue alert; check Alerts if not).
- [ ] **Preview:** the build log shows source maps uploaded, and `build/client` has no `.map` files served (`curl -I <preview>/assets/<some>.js.map` → 404).
- [ ] **Production, after merge:** open a post with `?utm_source=x` in a private window. Umami's realtime view shows the view with source `x` and your real city (not a Vercel region). The address bar no longer shows `utm_source`. Scroll to the end and the `read-to-end` event appears.
- [ ] **Production:** sign in as admin, reload. Umami's realtime view shows no new views from that browser.
- [ ] **Production:** Speed Insights shows data for `/blog/[slug]` within a day.
