# Comments: write first, sign in by email first, pixel avatars — design

**Date:** 2026-12-10 · **Size:** project · **Replaces:** the sign-up/sign-in section of
`2026-12-08-blog-design.md` ("Sign-up and sign-in (one form)").

## Intent

Today a signed-out reader who scrolls to the comments meets a sign-up form, and the form treats
everyone as new unless this browser happens to remember them. A returning commenter on a new phone
fills in their whole profile again. The reader came to say something, so the page should let them
say it first and ask who they are only when they press Post — and ask a returning reader for
nothing but their email and the code.

Commenters also get a face: a pixel-art avatar made for them automatically, which they can tweak,
or their own photo.

## Goals

- Every reader sees a comment box, signed in or not.
- Pressing Post while signed out keeps the comment and opens a sign-in window. Nothing typed is
  ever lost: not by closing the window, reloading, or failing a step.
- Sign-in asks for the email first. A returning reader enters the code and their comment posts by
  itself. Only a new reader is asked for a profile.
- Every comment shows an avatar: a DiceBear Pixel Art avatar by default, adjustable, or an uploaded
  photo.

## Non-goals

- Readers replying to each other (still Kartikay only).
- Passwords, social sign-in.
- Avatars anywhere other than comments and the account page (the post byline uses the author's
  photo from the separate post-authors design).
- Moderating photos before they appear. Kartikay removes after the fact.

## Anti-goals

- Revealing whether an email has an account to anyone who hasn't proved they own that inbox.
- A comment that silently disappears: if posting fails after sign-in, the draft stays in the box
  with the reason under it.
- Motion that slows down writing: nothing animates per keystroke.

## Constraints

- Posts are prerendered; comments, likes and sessions are fetched in the browser after load.
- Better Auth email-OTP. Today the account is created at code-check time and the create hook
  (`auth.server.ts:57-73`) refuses it unless first name, role, company and 18+ arrive with it.
- `user.firstName`, `handle` and `isAdult` are `NOT NULL`; `handle` is unique.
- The admin is whoever's handle has no dot (`kartikay`). Reader handles always contain a dot.
- Icons are Pikaicons only. Vercel hosting. 8 GB dev machine: no dev server or build without asking.

## Approaches

**Where the profile is asked for** (the decision that shapes the server work):

1. **Email first, profile after the code (chosen).** The account is created when the code checks
   out, with an unfinished profile; the server refuses comments from it until the profile is
   finished. Leaks nothing: only the inbox owner learns whether they were new.
2. **Profile first, as today, plus the browser-remembered shortcut.** No server change, but
   returning readers on a new device fill in everything again — the problem this fixes.
3. **Ask the server "is this email registered?" before sending a code.** Simplest UI, but anyone
   can test any email. Ruled out by the privacy rule in the original spec.

**Avatars:** DiceBear Pixel Art (CC0), chosen over Notionists, Lorelei and Boring Avatars because it
echoes the pixel-mosaic buttons. Stored as settings, not images. Own photos go to Vercel Blob.

## Design

### The comment box (`Comments.tsx`)

Always rendered under the thread, signed in or not:

```
Comments · 3
[ thread ]

(▦) Commenting as priya.stripe · Edit profile · Sign out      ← signed in only
┌──────────────────────────────────────────────┐
│ Write a comment…                             │
└──────────────────────────────────────────────┘
                                         [ Post ]
```

- **Draft:** saved to `localStorage` under `comment-draft:<slug>` as the reader types, restored on
  load, cleared only after the server accepts the comment. One draft per post.
- **Post, signed in:** posts as today.
- **Post, signed out:** validates the text first (empty / too long errors as today, no dialog for
  an invalid draft), then opens the sign-in dialog. The draft is already saved.
- **After the dialog signs someone in:** the draft posts automatically, the dialog closes, the
  comment appears in the thread. If that post fails (rate limit, network), the dialog closes, the
  draft stays in the box, and the error shows under it.
- The `comment-profile` localStorage cache and the "known email" shortcut in `CommentAuth.tsx` go.

### The sign-in dialog (new `SignInDialog`, flow in `SignInFlow`)

A native `<dialog>` opened with `showModal()`: focus moves in, Esc and the close button cancel,
focus returns to the Post button. Title: **Sign in to post your comment**.

1. **Email.** One field, **Send code**. The code is sent whether or not an account exists.
   Honeypot as today. Line under it: "No password. We email you a 6-digit code."
2. **Code.** "Code sent to priya@stripe.com", the 6-digit field, Resend (30s), Use a different
   email, **Verify**. Errors as today (expired / wrong / too many / network / not 6 digits).
3. **Profile — only when the account is new** (session user has `profileComplete: false`):
   first name, I'm a (Student / Working professional), Company or College (pre-filled from the
   email domain as today), I'm 18 or older (required), Email me when there's a new post, and the
   avatar (below). Live handle preview: "You'll show as priya.stripe". **Post comment**.
   The admin (`ADMIN_EMAIL`) is asked only for first name and avatar.
4. Signed in with a finished profile → dialog hands back to the comment box, which posts.

Closing the dialog at step 3 leaves an unfinished account signed in. The next Post reopens the
dialog straight at step 3.

`/account` keeps an inline sign-in for signed-out visitors, using the same `SignInFlow` without the
dialog and without auto-posting.

### Server: accounts with an unfinished profile

- New column `user.profile_complete boolean not null default false`. Migration sets it `true` for
  every existing row (they all signed up with a full profile).
- Create hook: no longer refuses an empty profile. It creates the row with `firstName: ""`,
  `isAdult: false`, a placeholder handle `new.<8 random chars>` (has a dot, so never admin-looking,
  unique), and `profileComplete: false`. The admin email still gets `handle: "kartikay"`.
- `additionalFields`: `firstName` and `isAdult` become `required: false` so Better Auth's own input
  check doesn't refuse the email-only sign-in before the hook runs (the columns stay `NOT NULL`;
  the hook always fills them). `profileComplete` is added with `input: false`, so the client's
  session carries it but can't set it. `avatar` is added as an optional string field.
- Update hook: when the update would make `validateSignup` pass, it builds the real handle (as
  today) and sets `profileComplete: true`. `isAdult` becomes updatable from the client.
- `POST /api/posts/:slug/comments`: 403 `{ error: "Finish your profile to comment" }` when
  `profileComplete` is false. The client treats it as "open the dialog at step 3".
- Unfinished accounts never appear anywhere: they have no comments.
- Privacy page: one line saying an account is created once you verify your email, even if you stop
  before finishing your profile, and that deleting it from `/account` removes it.

### Avatars

**Generated (default).** `@dicebear/core` + `@dicebear/pixel-art`. A user's avatar is
`createAvatar(pixelArt, { seed, ...options })`:

- New column `user.avatar text` (JSON `{ seed: string, options: Record<string, string[]> }`), null
  by default. Null means "seed = handle, no options", so everyone has an avatar with no backfill.
- The picker (in step 3 and on `/account`): the avatar at 96px, **Shuffle** (new random seed), and
  a few feature rows (hair, eyes, mouth, glasses, clothing colour) each with previous / next
  buttons. Saved with the profile via `updateUser`.
- Rendered in the browser to an SVG data URI, in a round 28px frame (comments) / 96px (picker), on
  `var(--surface)`, so it sits right in both themes.

**Uploaded photo.**

- **Upload a photo** in the picker. The browser crops to a centred square and resizes to 256×256
  WebP (canvas) before upload; anything that isn't an image is refused with a message.
- Upload goes straight from the browser to Vercel Blob (`@vercel/blob` client upload). New route
  `POST /api/avatar/upload` uses `handleUpload`; `onBeforeGenerateToken` requires a signed-in user
  with a finished profile and allows only `image/webp` up to 200 KB.
- The Blob URL is saved in the existing `user.image` column. `image` set → photo shown;
  otherwise the pixel avatar. **Remove photo** clears it and deletes the blob.
- Deleting an account deletes its blob.
- Kartikay sees **Remove photo** next to Reply / Delete on a comment whose author has one; it
  clears that user's `image` and deletes the blob (server checks `ADMIN_EMAIL`).
- Needs `BLOB_READ_WRITE_TOKEN` in the Vercel project.

**Comments API.** The loader also returns `avatar` and `image` per comment (both null for deleted
comments, like `handle`).

### Motion

| Where | Motion | Reduced motion |
| --- | --- | --- |
| Dialog open / close | Open: `opacity 0→1`, `scale .98→1`, 250ms `var(--ease-out)`, backdrop fades in 200ms. Close: 150ms to `scale .99`, `opacity 0`. `@starting-style` + `overlay`/`display` `allow-discrete` | Opacity only |
| Step change in the dialog | New step fades in from `translateY(4px)`, 200ms `var(--ease-out)`; dialog height animates to the measured new height, 250ms `var(--ease-out)` | Opacity only, height snaps |
| Your new comment in the thread | `opacity 0`, `translateY(8px)` → settled, 300ms `var(--ease-out)`; background from `var(--surface)` to transparent over 1.2s | Opacity only |
| Avatar shuffle / feature change | Cross-fade: `scale .25→1`, `opacity`, `blur 4px→0`, 300ms `var(--ease-swap)` | Instant swap |

Nothing animates on typing, in the code field, or on the comment list's first load.

### Tests

- `auth.test.ts`: create with an empty profile → unfinished account with a dotted placeholder
  handle; update that completes the profile → real handle and `profileComplete: true`; the admin
  path. (Extract the hook logic into pure functions in `auth.ts` to test it.)
- Comments: unfinished profile → 403.
- Avatar settings parse: bad or missing JSON falls back to `{ seed: handle }`.

## Builder's calls (made here, change if wrong)

- Placeholder handle format `new.<8 random>`.
- Which Pixel Art features get previous / next rows; the exact option names come from the
  installed `@dicebear/pixel-art` version.
- The avatar is round, like the site's own avatar.
- Unfinished accounts are not cleaned up automatically for now.
- `additionalFields` changes above (found reading Better Auth's required-field check, not decided
  with Kartikay).
- `avatar` JSON is validated on the server's update hook (known keys only, strings only, under
  1 KB) so a client can't store arbitrary data in it.

## Needs from Kartikay before shipping (not before building)

- A Vercel Blob store on the project and its `BLOB_READ_WRITE_TOKEN`.

## Left to the builder

- Component split between `Comments`, `SignInDialog`, `SignInFlow` and `AvatarPicker`.
- Whether DiceBear renders per comment or once per user per page (cache by user).
