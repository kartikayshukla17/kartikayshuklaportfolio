import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("blog", "routes/blog._index.tsx"),
  route("blog/:slug", "routes/blog.$slug.tsx"),
  route("account", "routes/account.tsx"),
  route("privacy", "routes/privacy.tsx"),
  route("api/account", "routes/api.account.tsx"),
  route("api/posts/:slug/like", "routes/api.posts.$slug.like.tsx"),
  route("api/posts/:slug/comments", "routes/api.posts.$slug.comments.tsx"),
  route("api/posts/:slug/email-subscribers", "routes/api.posts.$slug.email-subscribers.tsx"),
  route("unsubscribe", "routes/unsubscribe.tsx"),
  route("api/comments/:id", "routes/api.comments.$id.tsx"),
  route("api/comments/:id/photo", "routes/api.comments.$id.photo.tsx"),
  route("api/users/:id/photo", "routes/api.users.$id.photo.tsx"),
  route("api/avatar/upload", "routes/api.avatar.upload.tsx"),
  route("api/auth/*", "routes/api.auth.$.tsx"),
  route("monitoring", "routes/monitoring.tsx"),
  route("stats/api/send", "routes/stats.api.send.tsx"),
] satisfies RouteConfig;
