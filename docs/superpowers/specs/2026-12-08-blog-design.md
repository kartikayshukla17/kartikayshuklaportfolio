# Blog for the portfolio: design

Status: **written, awaiting Kartikay's approval.** Nothing is built yet.
Last updated: 2026-12-09.

## Intent

Kartikay writes full articles and publishes them on this site. Each post gets its own link, which he
shares on LinkedIn and X. Most readers arrive on a post, not on the home page, so the blog's first job
is to **route readers from the post into the portfolio** (work, journey, contact). Its second job is to
give them **reasons to come back**: replies to their comments, and email when there's a new post.

Readers can like posts without signing in. To comment they verify an email with a 6-digit code, and
their comments carry a public handle like `priya.stripe` (first name + company or college).

## Goals

- A post page per article, prerendered, with its own share card on LinkedIn and X.
- Every post leads into the portfolio: full site header, author strip at the end, links to projects.
- Email-code sign-up for commenters: first name, email, student / working professional, company or
  college, an "I'm 18 or older" checkbox, and an optional "email me new posts" checkbox.
- Public handle `firstname.company` on every comment.
- Commenters can edit their name, role and company, sign out, and delete their account.
- Anonymous likes. Kartikay can reply to and delete any comment.
- Emails that bring readers back: a reply notification, and new-post emails for those who opted in.

## Non-goals (for now)

- Other people writing posts. Kartikay is the only author. Guest posting is a later, separate project.
- A writing screen in the browser. Posts are MDX files in the repo.
- Threads deeper than one level. Only Kartikay replies to comments; readers don't reply to each other.
- Markdown, images or formatting in comments.

## Anti-goals (would make this a failure even if it works)

- Showing or leaking commenters' email addresses (the handle exists so the email never appears).
- Collecting more than needed: **no date of birth**. An 18+ checkbox is enough, and storing birth dates
  would mean knowingly holding minors' data.
- Streaks, badges, popups, pre-checked email boxes, or any other pressure to come back.
- The blog looking like a different site from the portfolio.
- Making the home page or post pages slower or less shareable than they are today.

## Constraints

- **Design: same as the portfolio.** The white sheet on the canvas, the 640px column (`--col`),
  Figtree and the `--mono` stack, the colour tokens in `app/app.css` (light and dark), `Dots` dividers,
  mono uppercase section labels, title-and-date rows, the existing button and field styles
  (`ContactLetter`, `AutoSizeInput`). Follow `DESIGN (1).md`: single centred column, generous spacing,
  every motion has a still equivalent under `prefers-reduced-motion`, WCAG AA contrast, keyboard
  reachable, visible focus.
- **Icons: Pikaicons only** (`@pikaicons/react` + `@pikaicons/core-free`). No other icon library.
- **Hosting: Vercel** (`vercel.json` exists, untracked).
- **Email: Resend.** Sending to the public needs a domain Kartikay owns, verified in Resend through
  its DNS records. A `*.vercel.app` URL can't be verified. The site itself can stay on its Vercel URL
  (share cards and cookies work there); only the "from" address needs the owned domain. As of
  2026-12-09 no such domain is set up: the contact form uses Web3Forms, not Resend.
- **Machine: 8 GB.** Builders must not start dev servers or production builds without asking
  Kartikay first. Verify with `npm test` and `npm run typecheck`.

## Approaches considered

| | Approach | Trade-off | |
|---|---|---|---|
| **A** | Add server routes to this React Router app on Vercel. Better Auth (email-code plugin) + Neon Postgres + Drizzle + Resend. | A small server to run, but one repo, one deploy, and a tested library handles codes, sessions and account deletion. Pages stay prerendered. | **Chosen** |
| B | Keep the site static; browser talks to Supabase (database + email codes). | Less code at first, but deleting accounts still needs a server function, its email needs Resend anyway, access rules live in Supabase's permission system, and free projects pause after a week without visits. | |
| C | Same as A, hand-written code generation, hashing, expiry and sessions. | No auth library, but every security detail is hand-written for a site holding strangers' emails. | |

Off-the-shelf comment widgets (Giscus, Disqus) were ruled out: they can't do the sign-up form or handle,
and Disqus brings ads and tracking.

**Why A:** Vercel is already chosen, everything stays in one codebase, the shared pages stay static,
and the privacy-critical parts come from a maintained library.

## Stack

- **App:** React Router (framework mode) with `ssr: true` and Vercel's React Router preset. Pages that
  don't change per visitor stay in `prerender` (home, `/blog`, every `/blog/<slug>`, `/privacy`).
  Comments, likes and auth are server routes. `vercel.json`'s `outputDirectory: build/client` must go,
  since the build now includes a server.
- **Posts:** MDX files in `app/posts/` (or similar) with frontmatter: `title`, `date`, `description`,
  optional `image` (share card), optional `projects` (ids from `app/data/projects.ts`). Reading time is
  computed. The post list is built from these files at build time.
- **Auth:** Better Auth with its email-OTP plugin. 6-digit codes, stored hashed, valid 10 minutes, a
  few wrong attempts allowed per code. Sessions last 90 days in an http-only cookie. Extra user fields:
  `firstName`, `role` (`student` | `professional`), `company`, `handle`, `isAdult` (must be true),
  `wantsNewPosts`. Rate-limit storage must be the database, not memory (serverless).
- **Database:** Neon Postgres (added through Vercel), queried with Drizzle. Better Auth's own tables
  plus `comments`, `likes`, and a record of which posts were emailed to subscribers.
- **Email:** Resend, through the React Router server. Codes, reply notifications, new-post emails,
  and a notice to Kartikay on each new comment.
- **Env vars:** `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `RESEND_API_KEY`,
  `EMAIL_FROM`, `ADMIN_EMAIL` (Kartikay's address; signing in with it gives admin powers).
  Add them to `.env.example` without values.

## Pages and routing

```
/                 Home. New "Writing" section after Work: latest 3 posts as title + date rows,
                  then "All posts →". New nav item "Writing".
/blog             Same sheet. Label "WRITING", every post as a title + date row, newest first.
/blog/<slug>      The post (below).
/account          Edit profile, sign out, delete account. Signed-in only; otherwise a sign-in form.
/privacy          What's stored, why the handle is public, how to delete.
/unsubscribe      One-click unsubscribe from new-post emails (signed token in the link).
```

On every page except home, the header's nav links point to `/#work`, `/#journey`, `/#stack`,
`/#contact`, and "Writing" points to `/blog`. The avatar goes to `/`. `useActiveSection` only runs
on home.

### Post page

```
[avatar]   Work  Writing  Journey  Stack  Contact   [theme]

← All posts
Why I moved down the stack                      (large, like the intro h1)
08 DEC 2026 · 6 MIN READ                        (mono, --muted)

body: reading text in --ink-2, headings, code blocks, images on rounded tiles

♥ 24                                             (like button + count)
• • •
[avatar] Kartikay Shukla builds products end to end, from the interface to the infrastructure.
         See my work →    Get in touch →        (/#work, /#contact)
         Projects in this post: Enquiry to Paid  (only if frontmatter lists projects)
• • •
COMMENTS · 5
  priya.stripe · 2 days ago
  Comment text…
     kartikay · AUTHOR · 1 day ago
     Reply text…
[ comment form, below ]
```

Each post has its own `title`, `description`, `og:title`, `og:description`, `og:image`, `og:url`
and `twitter:card`. `og:image` and `og:url` must be absolute URLs on the production domain.

The static HTML has no comments or like count. The page fetches them from server routes after it
loads, so the prerendered page stays fast and cacheable.

## Comments

### Sign-up and sign-in (one form)

```
Leave a comment
  First name     [ Priya                   ]
  Email          [ priya@stripe.com        ]
  I'm a          [ Working professional  ▾ ]   (Student / Working professional)
  Company        [ Stripe                  ]   (label is "College" for students)
  [✓] I'm 18 or older                          (required)
  [ ] Email me when there's a new post          (optional, unchecked by default)
                 [ Send code ]

  Code sent to priya@stripe.com    [ _ _ _ _ _ _ ]   Resend in 30s

  Commenting as priya.stripe · Edit profile · Sign out
  [ write your comment… ]                          [ Post ]
```

- A returning reader whose email already has an account only needs the email. Once they type a known
  email, the other fields can be skipped (the server decides; the form must not reveal whether an
  email is registered before the code is sent).
- **Company pre-fill:** for an email on a company domain, pre-fill Company from the domain
  (`stripe.com` → "Stripe"). Never for free-mail domains (gmail, outlook, hotmail, yahoo, icloud,
  proton, and similar). The reader can always change it.
- A hidden honeypot field (like `botcheck` in the contact form) silently drops bot submissions.
- A short line under the form links to `/privacy`.

### The handle

- `handle = slug(firstName) + "." + slug(company)`, lowercase ASCII, spaces and symbols removed:
  "Priya", "Stripe" → `priya.stripe`; "Rahul", "IIT Delhi" → `rahul.iitdelhi`.
- Unique. A clash gets a number: the second `priya.stripe` becomes `priya.stripe2`.
- Rebuilt when the profile changes, and it updates on all past comments (it belongs to the account).
- Kartikay's replies show `kartikay` plus an "AUTHOR" mono label.

### Kartikay as admin

- The site knows it's Kartikay by email: the signed-in user's verified email matches `ADMIN_EMAIL`
  (a Vercel environment variable, never written in the repo). He signs in with the same email-code
  flow as readers.
- The server checks `ADMIN_EMAIL` on every admin action (reply, delete, send new-post emails). The
  browser only decides what to show; it is never trusted.
- When the email is `ADMIN_EMAIL`, the sign-up form skips role and company, and the handle is always
  `kartikay` whatever the profile says. Reader handles always contain a dot, so no reader can get the
  bare `kartikay`.
- Admin security equals the security of that inbox; keep 2-step verification on it.

### Posting

- Plain text, up to 2,000 characters, line breaks kept. URLs become links with `rel="nofollow ugc"`.
- Comments appear immediately (the verified email makes people accountable) and Kartikay gets an
  email for each one with a link to it.
- Rate limit per account (for example, 5 comments per 10 minutes).
- Kartikay (signed in as `ADMIN_EMAIL`) sees "Reply" and "Delete" on every comment. When he replies,
  the commenter gets an email with the reply and a link back to the post.

### Account

- `/account`: edit first name, role, company (handle preview updates as they type); change the
  new-posts opt-in; sign out.
- **Delete account** needs a fresh 6-digit code. It removes the user, their sessions and all their
  comments. A deleted comment that has a reply from Kartikay stays as "comment deleted" so the reply
  still reads; otherwise it disappears.

## Likes

- No sign-in. One like per browser, using a random visitor id in a long-lived cookie, plus a per-IP
  rate limit. Clicking again removes the like.
- Counts are approximate by design, and that's acceptable.

## New-post emails

- Posts are files, so nothing knows when a new one goes live. When Kartikay is signed in as admin,
  each post shows a button "Email subscribers about this post". It sends once (the send is recorded so
  it can't happen twice) to everyone with `wantsNewPosts`.
- Each email has a one-click unsubscribe link and a `List-Unsubscribe` header.
- Resend's free plan allows 100 emails a day. Past that, send in daily batches or upgrade; the
  builder should make the sender work in batches.

## Testing

Pure logic gets unit tests with `node --test` (the project's existing setup): handle building and
clash numbering, company-from-domain, sign-up validation, comment validation, the URL-to-link step.
Auth, the database and email are checked by Kartikay on a Vercel preview deploy.

## Left to the builder

File and folder layout, the MDX setup for Vite, the Drizzle schema details, exact rate-limit numbers,
the email templates (plain, matching the site's voice), loading and error states for every form,
and the exact wording of the privacy page.
