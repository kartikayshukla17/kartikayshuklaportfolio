import type { Route } from "./+types/blog._index";
import { Footer } from "~/components/Footer";
import { Masthead } from "~/components/Masthead";
import { SITE_URL } from "~/data/site";
import { allPosts } from "~/lib/postRegistry";
import { formatPostDate, sortByNewest } from "~/lib/posts";

export function meta({}: Route.MetaArgs) {
  const title = "Writing — Kartikay Shukla";
  const description = "Posts on building products end to end, from the interface to the infrastructure.";
  return [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { property: "og:url", content: `${SITE_URL}/blog` },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}

export default function BlogIndex() {
  const posts = sortByNewest(allPosts);

  return (
    <div className="page">
      <Masthead home={false} />
      <main id="top">
        <section className="blog-index" aria-labelledby="blog-h">
          <h1 id="blog-h" className="label">
            Writing
          </h1>
          <ul className="index" aria-labelledby="blog-h">
            {posts.map((post) => (
              <li key={post.slug}>
                <a className="index__row" href={`/blog/${post.slug}`}>
                  <span className="index__name">{post.title}</span>
                  <span className="index__meta">{formatPostDate(post.date)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <Footer />
    </div>
  );
}
