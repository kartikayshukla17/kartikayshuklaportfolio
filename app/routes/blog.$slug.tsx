import type { Route } from "./+types/blog.$slug";
import { Comments } from "~/components/Comments";
import { Dots } from "~/components/Dots";
import { EmailSubscribersButton } from "~/components/EmailSubscribersButton";
import { Footer } from "~/components/Footer";
import { LikeButton } from "~/components/LikeButton";
import { Masthead } from "~/components/Masthead";
import { ScrollProgress } from "~/components/ScrollProgress";
import { site, SITE_URL } from "~/data/site";
import { formatPostDate } from "~/lib/posts";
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
            ← All posts
          </a>
          <h1 className="post__title">{post.title}</h1>
          <p className="post__meta">
            {formatPostDate(post.date)} · {post.readingMinutes} min read
          </p>
          <div className="prose post__body">
            <Component />
          </div>

          <LikeButton slug={post.slug} />
          <EmailSubscribersButton slug={post.slug} />

          <Dots />
          <div className="post__author">
            <a className="avatar" href="/" aria-label={`${site.name}, back to the home page`}>
              <img src="/assets/kartikay-avatar.webp" width={96} height={96} alt="" />
            </a>
            <div className="post__author-text">
              <p>{site.name} builds products end to end, from the interface to the infrastructure.</p>
              <p className="post__author-links">
                <a className="ilink" href="/#work">
                  See my work →
                </a>
                <a className="ilink" href="/#contact">
                  Get in touch →
                </a>
              </p>
              {post.projects.length > 0 && (
                <p className="post__author-projects">
                  Projects in this post:{" "}
                  {post.projects.map((project, i) => (
                    <span key={project.id}>
                      {i > 0 && ", "}
                      <a className="ilink" href={`/#p-${project.id}`}>
                        {project.title}
                      </a>
                    </span>
                  ))}
                </p>
              )}
            </div>
          </div>

          <Dots />
          <Comments slug={post.slug} />
        </article>
      </main>
      <Footer />
      <ScrollProgress label="Reading" />
    </div>
  );
}
