import { formatPostDate, latestPosts, type Post } from "~/lib/posts";
import { ArrowRight } from "./icons";

export function Writing({ posts: all }: { posts: Post[] }) {
  const posts = latestPosts(all, 3);
  if (posts.length === 0) return null;

  return (
    <section id="writing" className="block" aria-labelledby="writing-h">
      <h2 id="writing-h" className="label">
        Writing
      </h2>
      <ul className="index" aria-labelledby="writing-h">
        {posts.map((post) => (
          <li key={post.slug}>
            <a className="index__row" href={`/blog/${post.slug}`}>
              <span className="index__name">{post.title}</span>
              <span className="index__meta">{formatPostDate(post.date)}</span>
            </a>
          </li>
        ))}
      </ul>
      <a className="more" href="/blog">
        All posts <ArrowRight />
      </a>
    </section>
  );
}
