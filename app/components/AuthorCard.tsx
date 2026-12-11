import { DEFAULT_AUTHOR_ID, type Author } from "~/data/authors";
import { site } from "~/data/site";
import { formatPostDate } from "~/lib/posts";

type PostProject = { id: string; title: string };

export function AuthorByline({
  author,
  date,
  readingMinutes,
}: {
  author: Author;
  date: string;
  readingMinutes: number;
}) {
  return (
    <div className="byline">
      <img className="byline__photo" src={author.photo} width={32} height={32} alt="" />
      <div>
        <p className="byline__name">
          {author.name}
          {author.company && <span className="post__meta"> · {author.company}</span>}
        </p>
        <p className="post__meta">
          {formatPostDate(date)} · {readingMinutes} min read
        </p>
      </div>
    </div>
  );
}

export function AuthorCard({ author, projects }: { author: Author; projects: PostProject[] }) {
  const isHost = author.id === DEFAULT_AUTHOR_ID;

  const workLinks = (
    <>
      <a className="ilink" href="/#work">
        See my work <span aria-hidden="true">→</span>
      </a>
      <a className="ilink" href="/#contact">
        Get in touch <span aria-hidden="true">→</span>
      </a>
    </>
  );

  return (
    <div className="post__author">
      {isHost ? (
        <a className="avatar" href="/" aria-label={`${site.name}, back to the home page`}>
          <img src={author.photo} width={96} height={96} alt="" />
        </a>
      ) : (
        <span className="avatar">
          <img src={author.photo} width={96} height={96} alt="" />
        </span>
      )}
      <div className="post__author-text">
        <p className="post__author-bio">
          <span className="post__author-name">{author.name}</span> {author.bio}
        </p>
        {isHost ? (
          <p className="post__author-links">{workLinks}</p>
        ) : (
          <>
            {author.links && author.links.length > 0 && (
              <p className="post__author-links">
                {author.links.map((link) => (
                  <a key={link.url} className="ilink" href={link.url}>
                    {link.label}
                  </a>
                ))}
              </p>
            )}
            <p className="post__home-line">
              Published on {site.name}’s site · <a className="ilink" href="/#work">See my work <span aria-hidden="true">→</span></a> ·{" "}
              <a className="ilink" href="/#contact">Get in touch <span aria-hidden="true">→</span></a>
            </p>
          </>
        )}
        {projects.length > 0 && (
          <p className="post__author-projects">
            Projects in this post:{" "}
            {projects.map((project, i) => (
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
  );
}
