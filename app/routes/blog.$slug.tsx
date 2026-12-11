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
import { SITE_URL } from "~/data/site";
import { postsBySlug } from "~/lib/postRegistry";

export function loader({ params }: Route.LoaderArgs) {
  if (!postsBySlug[params.slug]) throw new Response("Not Found", { status: 404 });
  return null;
}

export function meta({ params }: Route.MetaArgs) {
  const post = postsBySlug[params.slug];
  if (!post) return [];

  const url = `${SITE_URL}/blog/${post.slug}`;
  const image = post.image ? `${SITE_URL}${post.image}` : `${SITE_URL}/share.jpg`;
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

export default function BlogPost({ params }: Route.ComponentProps) {
  const post = postsBySlug[params.slug];
  const { Component } = post;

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
            <ShareLinks url={`${SITE_URL}/blog/${post.slug}`} title={post.title} />
          </div>
          <div className="prose post__body">
            <Component />
          </div>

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
