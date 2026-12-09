import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("blog", "routes/blog._index.tsx"),
  route("blog/:slug", "routes/blog.$slug.tsx"),
  route("api/posts/:slug/like", "routes/api.posts.$slug.like.tsx"),
] satisfies RouteConfig;
