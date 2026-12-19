import { useEffect, useRef } from "react";
import { data } from "react-router";
import type { Route } from "./+types/blog.$slug";
import { AuthorByline, AuthorCard } from "~/components/AuthorCard";
import { Comments } from "~/components/Comments";
import { Dots } from "~/components/Dots";
import { EditLink } from "~/components/EditLink";
import { EmailSubscribersButton } from "~/components/EmailSubscribersButton";
import { Footer } from "~/components/Footer";
import { LikeButton } from "~/components/LikeButton";
import { Masthead } from "~/components/Masthead";
import { PostDemos } from "~/components/demos/PostDemos";
import { ScrollProgress } from "~/components/ScrollProgress";
import { ShareLinks } from "~/components/ShareLinks";
import { trackEvent } from "~/lib/umami";
import { SITE_URL } from "~/data/site";
import { shareTags } from "~/lib/shareMeta";
import { postCardPath } from "~/lib/postCard";
import { cacheControl } from "~/lib/cacheHeaders";
import { isAdminRequest } from "~/lib/admin.server";
import { blobStoreHost } from "~/lib/auth";
import { renderMarkdown } from "~/lib/markdown";
import { isValidSlug } from "~/lib/slug";
import { draftToPost, getDraftBySlug, getPublishedPost } from "~/lib/posts.server";

export async function loader({ params, request }: Route.LoaderArgs) {
  // Not a slug any post can have: a 404 without touching the database or the session.
  if (!isValidSlug(params.slug)) throw notFound();
  const post = await getPublishedPost(params.slug);
  if (post) return data({ ...post, isDraft: false }, { headers: { "Cache-Control": cacheControl("published") } });

  // Not published: only the admin may see the working copy. The renderer is a top-level import, kept out of the reader's bundle only because React Router drops imports used solely by a loader.
  if (await isAdminRequest(request)) {
    const row = await getDraftBySlug(params.slug);
    if (row) {
      const { html, readingMinutes } = renderMarkdown(row.draft.body, { imageHost: blobStoreHost(process.env.BLOB_READ_WRITE_TOKEN) });
      const today = new Date().toISOString().slice(0, 10);
      return data(
        { ...draftToPost(row, today), readingMinutes, bodyHtml: html, isDraft: true },
        { headers: { "Cache-Control": cacheControl("draft-as-admin") } },
      );
    }
  }
  throw notFound();
}

function notFound() {
  return new Response("Not Found", { status: 404, headers: { "Cache-Control": cacheControl("not-found") } });
}

// Only reached for a post that loaded; the 404's no-store is forwarded by root's headers().
export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return { "Cache-Control": loaderHeaders.get("Cache-Control") ?? cacheControl("not-found") };
}

export function meta({ loaderData: post }: Route.MetaArgs) {
  if (!post) return [];

  // The cover (live copy for a published post, working copy in the admin's draft view). Without one,
  // a published post gets its generated card; a draft has none yet, so it keeps the site card.
  const card = { slug: post.slug, title: post.title, description: post.description, authorName: post.author.name };
  const image = post.image
    ? { url: post.image, alt: post.imageAlt ?? "" }
    : post.isDraft
      ? undefined
      : { url: `${SITE_URL}${postCardPath(card)}`, alt: `${post.title}, by ${post.author.name}` };
  const imageTags = shareTags({ site: SITE_URL, path: `/blog/${post.slug}`, image });
  const title = `${post.title} — Kartikay Shukla`;
  if (post.isDraft) return [{ title }, { name: "robots", content: "noindex" }, ...imageTags];

  return [
    { title },
    { name: "description", content: post.description },
    { name: "author", content: post.author.name },
    { property: "og:title", content: post.title },
    { property: "og:description", content: post.description },
    { property: "og:type", content: "article" },
    ...imageTags,
  ];
}

export default function BlogPost({ loaderData: post }: Route.ComponentProps) {
  const endRef = useReadToEnd(post.slug);
  const bodyRef = useRef<HTMLDivElement>(null);

  return (
    <div className="page">
      <Masthead home={false} />
      <main id="top">
        <article className="post">
          {post.isDraft && (
            <p className="draft-banner" role="status">
              Draft — only you can see this
            </p>
          )}
          <a className="post__back" href="/blog">
            <span aria-hidden="true">←</span> All posts
          </a>
          <h1 className="post__title">{post.title}</h1>
          <div className="post__byline-row">
            <AuthorByline author={post.author} date={post.date} readingMinutes={post.readingMinutes} />
            <div className="post__tools">
              {!post.isDraft && <EditLink slug={post.slug} />}
              <ShareLinks url={`${SITE_URL}/blog/${post.slug}`} title={post.title} slug={post.slug} />
            </div>
          </div>
          <div ref={bodyRef} className="prose post__body" dangerouslySetInnerHTML={{ __html: post.bodyHtml }} />
          <PostDemos bodyRef={bodyRef} html={post.bodyHtml} />
          <div ref={endRef} aria-hidden="true" />

          {!post.isDraft && <LikeButton slug={post.slug} />}
          {!post.isDraft && <EmailSubscribersButton slug={post.slug} />}

          <Dots />
          <AuthorCard author={post.author} projects={post.projects} />

          {!post.isDraft && (
            <>
              <Dots />
              <Comments slug={post.slug} />
            </>
          )}
        </article>
      </main>
      <Footer />
      <ScrollProgress headings=".post__body h2, #comments-h" intro="Intro" />
    </div>
  );
}

/**
 * Counts a `read-to-end` event, once per page view, when the end of the post body scrolls into view:
 * the difference between a post that was opened and one that was read.
 */
function useReadToEnd(slug: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const end = ref.current;
    if (!end || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      trackEvent("read-to-end", { post: slug });
      observer.disconnect();
    });
    observer.observe(end);
    return () => observer.disconnect();
  }, [slug]);
  return ref;
}
