# Post authors, write-first comments and pixel avatars — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show every post's author, let readers write a comment before signing in (email first, profile only when new) inside a dialog, and give every commenter a DiceBear Pixel Art avatar or their own photo.

**Architecture:** Authors are a typed list in `app/data/authors.ts`, resolved from frontmatter at build time like `projects`. Sign-in moves to a native `<dialog>` driven by a `SignInFlow` component; the server lets an account exist with an unfinished profile (`profileComplete`) and refuses its comments until finished. Avatars are stored as settings JSON (`user.avatar`) and rendered in the browser; photos go to Vercel Blob and their URL lives in `user.image`.

**Tech Stack:** React Router 8 (framework mode, prerendered posts), React 19, plain CSS (`app/app.css`), Better Auth 1.7 email-OTP + Drizzle on Neon Postgres, `@dicebear/core` + `@dicebear/pixel-art`, `@vercel/blob`, Pikaicons.

**Specs:** `docs/superpowers/specs/2026-12-10-post-authors-design.md`, `docs/superpowers/specs/2026-12-10-comments-sign-in-avatars-design.md`. Executors read both.

## Global Constraints

- Never run `npm run dev|build|preview`, `react-router dev|build` or `vite`. Verify with `npx tsc --noEmit` and `node --experimental-strip-types --test "app/**/*.test.ts"`. `npm install` and `npm run db:generate` are fine.
- Icons from `@pikaicons/core-free` via `app/components/icons.tsx` only.
- Primary buttons are `PrimaryButton`; text fields use `className="field"`; selects use `SelectField`; busy state is `aria-busy`, not only `disabled`.
- Small metadata text uses the shared role (`.work__meta, .index__meta, .journey__year, .post__meta`: 13px / 500 / `--muted`), natural case, no `text-transform: uppercase`.
- Motion uses existing tokens: `--ease-out: cubic-bezier(.23, 1, .32, 1)`, `--ease-swap: cubic-bezier(0.2, 0, 0, 1)`; movement only under `@media (prefers-reduced-motion: no-preference)`.
- Copy uses curly apostrophes (’) and the ellipsis character (…).
- Files under `app/lib` and `app/data` that tests import must not touch `import.meta.env` without optional chaining (Node runs them directly).
- Uncommitted UI work from earlier in this session is on the branch: commit it (with Kartikay's OK) before Task 1, separately.

## Review Focus

1. **Signed-out reader closes the dialog midway, then reloads.** The draft is still in the box. → Task 5 test `draft survives a reload`.
2. **Reader verifies the code, closes the dialog at the profile step, presses Post later.** The dialog reopens straight at the profile step, not the email step. → Task 6 test `nextStep sends an unfinished session to profile`.
3. **Comment post fails after sign-in (429 rate limit).** The dialog closes, the draft stays, the server's message shows under the box. → Task 6 test `postAfterSignIn keeps the draft on failure`.
4. **A client sends `profileComplete: true` or a huge `avatar` blob through `updateUser`.** Ignored / refused by the server. → Task 3 tests `planProfileUpdate ignores client profileComplete` and `parseAvatarSettings refuses over 1 KB`.
5. **A placeholder handle clashes or reads as the admin.** Always contains a dot, never equals `kartikay`. → Task 3 test `placeholderHandle always has a dot`.

---

## Part A — Post authors

### Task 1: Authors list and frontmatter `author`

**Files:**
- Create: `app/data/authors.ts`
- Modify: `app/data/site.ts` (`import.meta.env?.VITE_SITE_URL`), `app/lib/posts.ts`, `app/lib/postRegistry.ts`
- Test: `app/lib/posts.test.ts`

**Interfaces:**
- Produces: `type Author = { id: string; name: string; company?: string; photo: string; bio: string; links?: { label: string; url: string }[] }`; `authorsById: Record<string, Author>`; `DEFAULT_AUTHOR_ID = "kartikay"`; `PostFrontmatter.author: string`; `resolveAuthor(id: string, slug: string): Author`; `LoadedPost.author: Author`.

- [ ] **Step 1: Write the failing tests** in `posts.test.ts`:
  - `toFrontmatter defaults author to kartikay`: `toFrontmatter(fullFields, "x").author === "kartikay"`.
  - `toFrontmatter keeps a given author`: with `author: " priya "` → `"priya"`.
  - `resolveAuthor finds kartikay`: `.name === "Kartikay Shukla"`, `.company === "Verchool Platforms"`, `.photo === "/assets/kartikay-avatar.webp"`.
  - `resolveAuthor throws on an unknown id`: `assert.throws(() => resolveAuthor("nobody", "x"), /Post "x" names unknown author "nobody"/)`.
- [ ] **Step 2: Run** `node --experimental-strip-types --test app/lib/posts.test.ts` → FAIL (`resolveAuthor` not exported).
- [ ] **Step 3: Implement.** `authors.ts` builds Kartikay's entry from `site.name` and `site.employer.name`, bio `"builds products end to end, from the interface to the infrastructure."`, no `links`. `posts.ts` imports `../data/authors.ts`. `postRegistry.ts` sets `author: resolveAuthor(meta.author, slug)`.
- [ ] **Step 4: Run** the tests and `npx tsc --noEmit` → PASS, exit 0.
- [ ] **Step 5: Commit** `Blog: authors list and post author frontmatter`.

### Task 2: Byline and end-of-post card

**Files:**
- Create: `app/components/AuthorCard.tsx`
- Modify: `app/routes/blog.$slug.tsx`, `app/app.css` (Post section)

**Interfaces:**
- Consumes: `LoadedPost.author`, `site`, `post.projects`.
- Produces: `AuthorByline({ author, date, readingMinutes })`, `AuthorCard({ author, projects })`.

- [ ] **Step 1: Byline** replaces the `.post__meta` paragraph: 32px round photo (`alt=""`, `width/height={32}`), line 1 `{name} · {company}` (name `--ink` 500, company in the metadata role; no company → name only), line 2 `{formatPostDate(date)} · {n} min read` in `.post__meta`. Classes `.byline`, `.byline__photo`, `.byline__name`.
- [ ] **Step 2: End card.** `author.id === DEFAULT_AUTHOR_ID` → today's card unchanged, bio text from `author.bio`. Otherwise the guest card (photo, `{name} {bio}`, their `links` as `.ilink`s), then `<p class="post__home-line">Published on Kartikay Shukla’s site · See my work → · Get in touch →</p>`, then Projects in this post when listed.
- [ ] **Step 3: Meta.** `meta()` adds `{ name: "author", content: post.author.name }`.
- [ ] **Step 4: Verify** `npx tsc --noEmit` exit 0; tests still pass. To see a guest card without a guest post, temporarily add an author `test` and `author: test` to one post, check types, then revert both.
- [ ] **Step 5: Commit** `Blog: author byline and author card`.

## Part B — Comments, sign-in and avatars

### Task 3: Pure account logic (new accounts, profile completion, avatar settings)

**Files:**
- Modify: `app/lib/auth.ts`
- Create: `app/lib/avatar.ts`
- Test: `app/lib/auth.test.ts`, `app/lib/avatar.test.ts`

**Interfaces:**
- Produces:
  - `placeholderHandle(random: string): string` → `` `new.${random}` ``.
  - `planNewUser(input: Partial<SignupFields>, opts: { isAdmin: boolean; random: string }): { firstName: string; role: string | null; company: string | null; isAdult: boolean; handle: string; profileComplete: boolean; handleBase?: string }`. Full valid profile → `profileComplete: true`, `handleBase: buildHandle(...)` (server makes it unique). Anything missing → `firstName: ""`, `isAdult: false`, `handle: placeholderHandle(random)`, `profileComplete: false`. Admin → `handle: "kartikay"`, `role/company: null`, `profileComplete` true only when `firstName` is set.
  - `planProfileUpdate(current: { firstName: string; role: string | null; company: string | null; isAdult: boolean; profileComplete: boolean }, data: Record<string, unknown>, opts: { isAdmin: boolean }): { data: Record<string, unknown>; handleBase?: string }` — strips any client `profileComplete`, merges, sets `profileComplete: true` and `handleBase` when `validateSignup` passes on the merged values.
  - `type AvatarSettings = { seed: string; options: Record<string, string[]> }`; `AVATAR_OPTION_KEYS = ["hair", "eyes", "mouth", "glasses", "clothingColor"] as const`; `parseAvatarSettings(raw: string | null | undefined, handle: string): AvatarSettings`; `serializeAvatarSettings(s: AvatarSettings): string` (throws when the result is over 1024 bytes or has unknown keys / non-string values).
- [ ] **Step 1: Write failing tests:** `placeholderHandle always has a dot` (and `!== "kartikay"`); `planNewUser with an email only gives an unfinished account`; `planNewUser with a full profile is complete`; `planNewUser for the admin`; `planProfileUpdate completes a profile`; `planProfileUpdate ignores client profileComplete` (data `{ profileComplete: true }` alone on an unfinished user → result has no `profileComplete: true`); `parseAvatarSettings falls back to the handle seed` (null, `"{"`, `"[]"`); `parseAvatarSettings drops unknown keys`; `parseAvatarSettings refuses over 1 KB` (falls back); `serializeAvatarSettings throws on unknown keys`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** in `auth.ts` / `avatar.ts`. Over-limit or malformed input in `parseAvatarSettings` returns `{ seed: handle, options: {} }`.
- [ ] **Step 4: Run** tests → PASS.
- [ ] **Step 5: Commit** `Blog: account and avatar logic for email-first sign-in`.

### Task 4: Schema, migration, auth hooks, comments API

**Files:**
- Modify: `app/db/schema.ts`, `app/lib/auth.server.ts`, `app/routes/api.posts.$slug.comments.tsx`, `app/lib/comments.ts`
- Create: `drizzle/0006_*.sql` (generated, then hand-edited)
- Test: `app/lib/comments.test.ts`

**Interfaces:**
- Consumes: `planNewUser`, `planProfileUpdate`, `parseAvatarSettings`, `serializeAvatarSettings`.
- Produces: `user.profileComplete: boolean`, `user.avatar: string | null`; session user carries `profileComplete`, `avatar`, `image`; `commentGate(user: { profileComplete: boolean }): null | "profile-incomplete"`; comments loader rows gain `avatar: string | null`, `image: string | null`; POST 403 body `{ error: "Finish your profile to comment", code: "profile-incomplete" }`.

- [ ] **Step 1: Failing test** `commentGate refuses an unfinished profile` / `allows a finished one`.
- [ ] **Step 2: Run** → FAIL. **Step 3:** implement `commentGate` in `comments.ts`; run → PASS.
- [ ] **Step 4: Schema.** `profileComplete: boolean("profile_complete").notNull().default(false)`, `avatar: text("avatar")`. Run `npm run db:generate`; append to the generated SQL: `UPDATE "user" SET "profile_complete" = true;--> statement-breakpoint`.
- [ ] **Step 5: Auth config.** `additionalFields`: `firstName` and `isAdult` → `required: false`; add `profileComplete: { type: "boolean", required: false, defaultValue: false, input: false }`, `avatar: { type: "string", required: false }`. Create hook calls `planNewUser` (random = 8 chars from `crypto.randomUUID()` hex), runs `resolveUniqueHandle(handleBase)` when present. Update hook calls `planProfileUpdate`; when `data.avatar` is present, replaces it with `serializeAvatarSettings(parseAvatarSettings(data.avatar, current.handle))`; rebuilds the handle as today.
- [ ] **Step 6: Comments API.** POST returns the 403 above when `commentGate(session.user)`. Loader selects `user.avatar`, `user.image`; deleted rows null them like `handle`.
- [ ] **Step 7: Verify** `npx tsc --noEmit` exit 0, all tests pass. Run the migration only with Kartikay's OK (`npm run db:migrate` hits the real database).
- [ ] **Step 8: Commit** `Blog: accounts can start with an unfinished profile`.

### Task 5: Comment box for everyone, with a saved draft

**Files:**
- Create: `app/lib/commentDraft.ts`
- Modify: `app/components/Comments.tsx`, `app/app.css`
- Test: `app/lib/commentDraft.test.ts`

**Interfaces:**
- Produces: `draftKey(slug: string): string` → `` `comment-draft:${slug}` ``; `readDraft(storage: Pick<Storage, "getItem">, slug): string`; `writeDraft(storage: Pick<Storage, "setItem" | "removeItem">, slug, text)` (empty text removes the key); `clearDraft(storage, slug)`. All swallow storage errors. `Comments` gains internal `requestSignIn(): void` (wired in Task 6).

- [ ] **Step 1: Failing tests** with an in-memory storage: `draft survives a reload` (write, then a fresh read returns it); `empty draft removes the key`; `drafts are per post`; `storage that throws reads as empty`.
- [ ] **Step 2: Run** → FAIL. **Step 3:** implement. **Step 4:** run → PASS.
- [ ] **Step 5: Comments.tsx.** The form renders signed in or out. Draft restored on mount, written on change, cleared after a 2xx post. Signed-out Post: run `validateCommentText` first (same errors as today), then `requestSignIn()`. The "Commenting as" line shows only when signed in. Remove the "Leave a comment" heading, intro and inline `<CommentAuth />`.
- [ ] **Step 6: Verify** tsc exit 0. **Step 7: Commit** `Blog: comment box for every reader, draft kept`.

### Task 6: Sign-in dialog with email first

**Files:**
- Create: `app/components/SignInFlow.tsx`, `app/components/SignInDialog.tsx`, `app/lib/signInFlow.ts`
- Delete: `app/components/CommentAuth.tsx`
- Modify: `app/components/Comments.tsx`, `app/routes/account.tsx`, `app/routes/privacy.tsx`, `app/app.css`
- Test: `app/lib/signInFlow.test.ts`

**Interfaces:**
- Consumes: `commentDraft`, `PrimaryButton`, `SelectField`, `describeErrors`, `companyFromEmailDomain`, session `profileComplete`.
- Produces: `type Step = "email" | "code" | "profile"`; `nextStep(session: { user?: { profileComplete: boolean } } | null): Step | "done"`; `postAfterSignIn(post: () => Promise<Response>): Promise<{ ok: true } | { ok: false; message: string }>` (429 → the server's `error`, other failures → "Couldn’t post that. Try again.", network → "Couldn’t reach the server. Check your connection and try again."); `SignInFlow({ onDone(): void; mode: "dialog" | "inline" })`; `SignInDialog({ open: boolean; onClose(): void; onSignedIn(): void })`.

- [ ] **Step 1: Failing tests:** `nextStep with no session is email`; `nextStep sends an unfinished session to profile`; `nextStep with a finished profile is done`; `postAfterSignIn keeps the draft on failure` (429 response with `{ error: "Slow down" }` → `{ ok: false, message: "Slow down" }`); `postAfterSignIn ok on 201`.
- [ ] **Step 2: Run** → FAIL. **Step 3:** implement `signInFlow.ts`. **Step 4:** run → PASS.
- [ ] **Step 5: SignInFlow.** Email step (one `.field`, honeypot, "No password. We email you a 6-digit code.", Send code), code step (as today's code form: Resend 30s, Use a different email, Verify, same error copy), profile step (first name, `SelectField` I’m a, Company/College with domain pre-fill, 18+ required, new-post emails, avatar slot filled in Task 7, live "You’ll show as {buildHandle(...)}", button **Post comment** in dialog mode / **Save** inline). Submit-time validation with "Still needed: …" as in today's `CommentAuth`. Profile saves via `authClient.updateUser({ firstName, role, company, isAdult, wantsNewPosts })`. Admin email: first name only.
- [ ] **Step 6: SignInDialog.** Native `<dialog>` + `showModal()`/`close()` driven by `open`; title "Sign in to post your comment"; close button (Pikaicons X, `aria-label="Close"`); Esc → `onClose`; focus returns to the opener. Starts at `nextStep(session)`.
- [ ] **Step 7: Wire Comments.** `requestSignIn` opens the dialog. `onSignedIn` → `postAfterSignIn`; ok → clear draft, append, close; failure → close, show message under the box, keep draft. A 403 `profile-incomplete` from a normal post reopens the dialog.
- [ ] **Step 8: Account page and privacy.** `/account` signed-out uses `<SignInFlow mode="inline" />`; signed-in with `profileComplete: false` shows the profile step inline. Privacy page adds: "An account is created as soon as you verify your email, even if you stop before finishing your profile. Delete it any time from your account page." Delete `CommentAuth.tsx` and the `comment-profile` cache.
- [ ] **Step 9: Verify** tsc exit 0, all tests pass. **Step 10: Commit** `Blog: email-first sign-in in a dialog`.

### Task 7: Pixel Art avatars

**Files:**
- Create: `app/components/Avatar.tsx`, `app/components/AvatarPicker.tsx`
- Modify: `package.json` (`npm install @dicebear/core @dicebear/pixel-art`), `app/components/Comments.tsx`, `app/components/SignInFlow.tsx`, `app/routes/account.tsx`, `app/components/icons.tsx`, `app/app.css`

**Interfaces:**
- Consumes: `parseAvatarSettings`, `serializeAvatarSettings`, `AVATAR_OPTION_KEYS`.
- Produces: `Avatar({ handle: string; avatar: string | null; image: string | null; size: 28 | 32 | 96 })` (photo when `image`, else pixel art; `alt=""`); `AvatarPicker({ handle: string; value: AvatarSettings; onChange(next: AvatarSettings): void })`.

- [ ] **Step 1: Avatar.** `createAvatar(pixelArt, { seed, ...options }).toDataUri()` memoized per `(seed, options)`; round frame on `var(--surface)`.
- [ ] **Step 2: AvatarPicker.** 96px preview; **Shuffle** (new random seed, options cleared); one row per `AVATAR_OPTION_KEYS` entry with previous / next buttons (Pikaicons chevrons, `aria-label="Previous hair"` / `"Next hair"`) cycling that option's values from the installed style's schema. Value saved through `updateUser({ avatar: serializeAvatarSettings(value) })` with the profile.
- [ ] **Step 3: Place it.** 28px beside each comment's meta line; 32px in "Commenting as"; picker in the profile step and on `/account` (Edit profile).
- [ ] **Step 4: Verify** tsc exit 0; tests pass. **Step 5: Commit** `Blog: pixel art avatars`.

### Task 8: Photo upload and removal

**Files:**
- Create: `app/routes/api.avatar.upload.tsx`, `app/routes/api.users.$id.photo.tsx`, `app/lib/avatarImage.ts`
- Modify: `app/routes.ts`, `package.json` (`npm install @vercel/blob`), `app/components/AvatarPicker.tsx`, `app/components/Comments.tsx`, `app/routes/api.account.tsx`, `app/routes/privacy.tsx`
- Test: `app/lib/avatarImage.test.ts`

**Interfaces:**
- Produces: `squareCrop(width: number, height: number): { sx: number; sy: number; size: number }` (centred square); `toAvatarWebp(file: File): Promise<Blob>` (browser only: decode, `squareCrop`, draw to a 256×256 canvas, `toBlob("image/webp", 0.85)`; non-image → throws `"not-an-image"`); `POST /api/avatar/upload` (`handleUpload`, `onBeforeGenerateToken` requires a session with `profileComplete`, `allowedContentTypes: ["image/webp"]`, `maximumSizeInBytes: 200 * 1024`); `DELETE /api/users/:id/photo` (own id, or admin via `ADMIN_EMAIL`; clears `user.image`, `del()`s the blob).
- [ ] **Step 1: Failing tests** for `squareCrop`: landscape 400×200 → `{ sx: 100, sy: 0, size: 200 }`; portrait 200×400 → `{ sx: 0, sy: 100, size: 200 }`; square stays whole.
- [ ] **Step 2: Run** → FAIL. **Step 3:** implement. **Step 4:** run → PASS.
- [ ] **Step 5: Routes.** Add both to `app/routes.ts`. After upload, `updateUser({ image: blob.url })`. Account deletion `del()`s `user.image` when set.
- [ ] **Step 6: UI.** Picker: **Upload a photo** (file input, `accept="image/*"`), **Remove photo** when set, error "That file isn’t an image. Choose a JPG, PNG or WebP." Comments: admin sees **Remove photo** beside Reply / Delete when the comment's `image` is set (inline confirm like Delete).
- [ ] **Step 7: Privacy page.** "If you upload a photo, it’s stored with Vercel and shown next to your comments. Remove it from your account page."
- [ ] **Step 8: Verify** tsc exit 0, tests pass. Note for Kartikay: `BLOB_READ_WRITE_TOKEN` must exist in Vercel before this ships. **Step 9: Commit** `Blog: photo avatars`.

### Task 9: Motion

**Files:**
- Modify: `app/app.css`, `app/components/SignInDialog.tsx`, `app/components/Comments.tsx`, `app/components/AvatarPicker.tsx`

- [ ] **Step 1: Dialog.** `dialog.signin` and `::backdrop`: open `opacity 0→1`, `scale .98→1`, 250ms `var(--ease-out)`, backdrop 200ms; close 150ms to `scale .99` + `opacity 0`; `@starting-style`, `transition-behavior: allow-discrete` on `display` and `overlay`. Reduced motion: opacity only.
- [ ] **Step 2: Step change.** Incoming step `translateY(4px)`→0 + fade, 200ms `var(--ease-out)`; dialog body height animates to the measured height (ResizeObserver on an inner wrapper), 250ms `var(--ease-out)`. Reduced motion: opacity only, height snaps.
- [ ] **Step 3: New comment.** The comment just posted gets `data-new`: `opacity 0`, `translateY(8px)` → settled 300ms `var(--ease-out)`; background `var(--surface)` → transparent over 1.2s. Reduced motion: opacity only.
- [ ] **Step 4: Avatar swap.** Keyed cross-fade on the preview: `scale .25→1`, `opacity`, `blur 4px→0`, 300ms `var(--ease-swap)`. Reduced motion: instant.
- [ ] **Step 5: Verify** tsc exit 0. Ask Kartikay before starting a dev server to look at the motion. **Step 6: Commit** `Blog: motion for sign-in and new comments`.
