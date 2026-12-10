# Post authors — design

**Date:** 2026-12-10 · **Size:** small change

## Intent

Guest authors are coming. Every post should already say who wrote it, read from the post's data
rather than assumed to be Kartikay, so adding a guest is a data change and not a redesign.

## Goals

- Every post shows its author under the title: photo, name, company.
- A guest's post ends with the guest's card first, then a short line pointing back to Kartikay's
  work, so the portfolio benefit survives on every post.
- Kartikay's own posts look and read as they do today, plus the byline.

## Non-goals (for now)

- Author on the /blog and home page lists.
- Author pages (`/blog/author/priya`).
- The "Author" label in comments for guests. Today it means "the admin". Later: an optional
  `email` on an author entry, matched against the signed-in user.
- Authors in the database.

## Approaches

1. **One authors list in code (chosen).** `app/data/authors.ts`, referenced by id from frontmatter,
   unknown ids fail the build. Same pattern as `projects:` / `projects.ts` / `resolveProjects`.
   One place to edit a guest who writes several posts.
2. **Author fields in each post's frontmatter.** Simplest today, but a repeat guest's details are
   copied into every post and drift.
3. **Authors in the database, tied to accounts.** Editable without a deploy, and would give guests
   the comment badge, but posts are prerendered without a database. Too heavy now.

## Design

**Data.** `app/data/authors.ts`:

```ts
type Author = {
  id: string;            // "kartikay"
  name: string;          // "Kartikay Shukla"
  company?: string;      // "Verchool Platforms"
  photo: string;         // "/assets/authors/kartikay.webp" (square, ≥ 96px)
  bio: string;           // finishes "{name} …": "builds products end to end, from the interface to the infrastructure."
  links?: { label: string; url: string }[];  // guests only; Kartikay's card keeps its own links
};
```

Kartikay's entry reads name and company from `site.ts` (`site.name`, `site.employer.name`) so
there's one source. The existing `/assets/kartikay-avatar.webp` is reused, not copied.

**Frontmatter.** Optional `author: <id>`. Missing means `kartikay`, so the two existing posts need
no edit. `toFrontmatter` returns `author`; `resolveAuthor(id, slug)` throws on an unknown id.
`LoadedPost` gains `author: Author`.

**Byline**, between the title and the body, replacing today's lone date line:

```
← All posts
Why Claude Code compacts at 40% of the context window

(•)  Kartikay Shukla · Verchool Platforms
     10 Dec 2026 · 5 min read
```

32px round photo (decorative, `alt=""`, the name is beside it). Name in `--ink` 500, company and
the date line in the shared metadata role (13px / 500 / `--muted`). No company → name only.

**End-of-post card.**

- Kartikay's post: exactly today's card (photo, bio, See my work →, Get in touch →, Projects in
  this post), with the bio now from his author entry.
- Guest's post: the guest's card (photo, "{name} {bio}", their links if any), then one line:
  `Published on Kartikay Shukla's site · See my work → · Get in touch →`, with Projects in this
  post under it when listed.

**Meta.** Add `<meta name="author">` with the author's name.

**Tests.** In `posts.test.ts`: a missing `author` defaults to `kartikay`; an unknown id throws.

## Left to the builder

- Byline spacing and the exact line under a guest card, inside the existing tokens.
- Whether the shared card markup becomes an `AuthorCard` component (likely, since it renders in two
  shapes).
