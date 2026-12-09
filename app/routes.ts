import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("blog", "routes/blog._index.tsx"),
  route("blog/:slug", "routes/blog.$slug.tsx"),
  route("api/posts/:slug/like", "routes/api.posts.$slug.like.tsx"),
  route("api/posts/:slug/comments", "routes/api.posts.$slug.comments.tsx"),
  route("api/auth/*", "routes/api.auth.$.tsx"),
] satisfies RouteConfig;
