import type { ComponentType } from "react";
import type { Author } from "~/data/authors";
import type { Project } from "~/data/projects";
import { resolveAuthor, resolveProjects, toFrontmatter, type Post } from "./posts";

export type LoadedPost = Omit<Post, "projects" | "author"> & {
  author: Author;
  projectIds: string[];
  projects: Project[];
  Component: ComponentType;
};

type PostModule = { default: ComponentType; frontmatter: Record<string, unknown> };

/**
 * Vite glob, not plain fs: MDX files are compiled to components by the mdx() plugin, and this
 * is the only way to get at that compiled output. `frontmatter` is a named export the plugin
 * adds (see vite.config.ts) — it already carries the computed reading time alongside the
 * post's own fields, so there's no second import of the same file to read as plain text.
 */
const modules = import.meta.glob<PostModule>("../posts/*.mdx", { eager: true });

function slugFor(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1).replace(/\.mdx$/, "");
}

export const postsBySlug: Record<string, LoadedPost> = {};

for (const [path, mod] of Object.entries(modules)) {
  const slug = slugFor(path);
  const fields = mod.frontmatter;
  const { projects: projectIds, author: authorId, ...meta } = toFrontmatter(fields, slug);
  const readingMinutes = Number(fields.readingMinutes) || 1;
  postsBySlug[slug] = {
    ...meta,
    slug,
    readingMinutes,
    author: resolveAuthor(authorId, slug),
    projectIds,
    projects: resolveProjects(projectIds, slug),
    Component: mod.default,
  };
}

export const allPosts: LoadedPost[] = Object.values(postsBySlug);
