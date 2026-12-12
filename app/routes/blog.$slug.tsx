import { useEffect, useRef } from "react";
import { data } from "react-router";
import type { Route } from "./+types/blog.$slug";
import { AuthorByline, AuthorCard } from "~/components/AuthorCard";
import { Comments } from "~/components/Comments";
import { Dots } from "~/components/Dots";
import { EmailSubscribersButton } from "~/components/EmailSubscribersButton";
import { Footer } from "~/components/Footer";
import { LikeButton } from "~/components/LikeButton";
import { Masthead } from "~/components/Masthead";
import { ScrollProgress } from "~/components/ScrollProgress";
import { ShareLinks } from "~/components/ShareLinks";
import { trackEvent } from "~/lib/umami";
import { SITE_URL } from "~/data/site";
import { cacheControl } from "~/lib/cacheHeaders";
import { getPublishedPost } from "~/lib/posts.server";

export async function loader({ params }: Route.LoaderArgs) {
  const post = await getPublishedPost(params.slug);
  if (!post) throw new Response("Not Found", { status: 404, headers: { "Cache-Control": cacheControl("not-found") } });
  return data(post, { headers: { "Cache-Control": cacheControl("published") } });
}

// Only reached for a post that loaded; the 404's no-store is forwarded by root's headers().
export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return { "Cache-Control": loaderHeaders.get("Cache-Control") ?? cacheControl("not-found") };
}

export function meta({ loaderData: post }: Route.MetaArgs) {
  if (!post) return [];

  const url = `${SITE_URL}/blog/${post.slug}`;
  const image = post.image ?? `${SITE_URL}/share.jpg`;
  const title = `${post.title} — Kartikay Shukla`;

  return [
    { title },
    { name: "description", content: post.description },
    { name: "author", content: post.author.name },
    { property: "og:title", content: post.title },
    { property: "og:description", content: post.description },
    { property: "og:type", content: "article" },
    { property: "og:url", content: url },
    { property: "og:image", content: image },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}

export default function BlogPost({ loaderData: post }: Route.ComponentProps) {
  const endRef = useReadToEnd(post.slug);

  return (
    <div className="page">
      <Masthead home={false} />
      <main id="top">
        <article className="post">
          <a className="post__back" href="/blog">
            <span aria-hidden="true">←</span> All posts
          </a>
          <h1 className="post__title">{post.title}</h1>
          <div className="post__byline-row">
            <AuthorByline author={post.author} date={post.date} readingMinutes={post.readingMinutes} />
            <ShareLinks url={`${SITE_URL}/blog/${post.slug}`} title={post.title} slug={post.slug} />
          </div>
          <div className="prose post__body" dangerouslySetInnerHTML={{ __html: post.bodyHtml }} />
          <div ref={endRef} aria-hidden="true" />

          <LikeButton slug={post.slug} />
          <EmailSubscribersButton slug={post.slug} />

          <Dots />
          <AuthorCard author={post.author} projects={post.projects} />

          <Dots />
          <Comments slug={post.slug} />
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
