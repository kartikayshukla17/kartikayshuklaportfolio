# Blog for the portfolio: design (draft)

Status: **draft, not approved.** Open questions are listed at the end. Nothing is built yet.
Last updated: 2026-12-08.

## Intent

Kartikay writes full articles and publishes them on this site. Each post gets its own link, which he
shares on LinkedIn and X. Readers who arrive from those links can comment on the post, and the post
shows counts (likes, comments, possibly views).

## What is decided

- **Same template as the portfolio** (Kartikay's call). The blog uses the existing look: white sheet on
  the grey canvas, the same centred column, Figtree / DM Mono, the same colour tokens in `app/app.css`,
  dot dividers, mono uppercase section labels, title-and-date rows. No separate blog theme.
- **Posts are MDX files in this repo** (Claude's call, open to override). Write a `.mdx` file, push, the
  site rebuilds. No admin screens or login for writing; posts are versioned in git.
  The alternative considered: a writing screen on the site (login, browser editor, posts in a
  database). More convenient from a phone, but needs auth, an editor and drafts, so it was set aside.
- **Every post has its own prerendered HTML page** with its own share tags (`og:title`,
  `og:description`, `og:image`, `twitter:card`), so LinkedIn and X show a proper card. The site already
  prerenders, so this fits the current setup.

## Pages

```
HOME (existing page, one new section between Products/Archive and Journey)
  WRITING
  Why I moved down the stack          08.DEC.2026
  Catching Electron signing bugs      21.NOV.2026
  See all posts →

/blog          same sheet: label "WRITING", every post as a title + date row

/blog/<slug>   same sheet and column
  ← All posts
  Post title (large)
  08 DEC 2026 · 6 min read          (mono, grey)
  body: 17px Figtree, code blocks, images
  ────────────────────────
  ♥ 24   💬 5                        (like button + counts)
  COMMENTS
  …thread…   [ write a comment ]
```

A nav item "Writing" is likely; to confirm when building.

## Constraint this introduces

The site is currently fully static (`ssr: false` + `prerender` in `react-router.config.ts`): no server,
no database. Comments and counts need storage, so the blog adds either:

1. a hosted database/service the browser talks to directly (the site stays static), or
2. a runtime server (switch React Router to `ssr: true` and host on a Node or edge platform), or
3. a third-party comment system embedded in each post.

Which one depends on the open questions below. This also decides where the site is hosted.

## Open questions (Kartikay's to answer)

1. **Who can comment?**
   - Sign in with GitHub or Google: a real identity on every comment, almost no spam; readers from
     LinkedIn must sign in first. Claude's pick for a developer blog.
   - Name and email, no sign-in: easiest for readers; needs spam filtering and a way to delete
     comments.
2. **Which counts?** Likes, comment count, views, or some of these. Whether likes need sign-in.
3. **Moderation and notifications.** Should comments appear at once or after approval? Should a new
   comment email him?
4. **Hosting.** Any existing preference (Vercel, Netlify, Cloudflare)? It follows from the backend
   choice above.

## Next steps

1. Answer the open questions.
2. Choose the backend approach from the three above (Claude to lay out the trade-offs with a pick).
3. Finish this design, get approval, then write the implementation plan.
