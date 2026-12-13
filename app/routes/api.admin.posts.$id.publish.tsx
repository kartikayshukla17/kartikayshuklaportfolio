import type { Route } from "./+types/api.admin.posts.$id.publish";
import { adminEndpoint, adminJson } from "~/lib/admin.server";
import { publishPost } from "~/lib/posts.server";

export async function action({ request, params }: Route.ActionArgs) {
  return adminEndpoint(request, async () => {
    if (request.method !== "POST") return adminJson({ error: "Method not allowed" }, 405);
    const result = await publishPost(params.id, new Date());
    switch (result.kind) {
      case "not-found":
        return adminJson({ error: "Not found" }, 404);
      case "not-allowed":
        return adminJson({ error: result.reason }, 409);
      case "stale":
        return adminJson({ error: "Edited somewhere else" }, 409);
      case "invalid":
        return adminJson({ error: "Can't publish yet", problems: result.problems }, 422);
      case "published":
        return adminJson({ slug: result.slug, date: result.date });
    }
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  return adminEndpoint(request, async () => adminJson({ error: "Method not allowed" }, 405));
}
