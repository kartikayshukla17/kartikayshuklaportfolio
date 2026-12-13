import type { Route } from "./+types/api.admin.posts.$id.unpublish";
import { adminEndpoint, adminJson } from "~/lib/admin.server";
import { unpublishPost } from "~/lib/posts.server";

export async function action({ request, params }: Route.ActionArgs) {
  return adminEndpoint(request, async () => {
    if (request.method !== "POST") return adminJson({ error: "Method not allowed" }, 405);
    const result = await unpublishPost(params.id);
    if (result === "not-found") return adminJson({ error: "Not found" }, 404);
    if (result === "not-published") return adminJson({ error: "This post isn't published." }, 409);
    return adminJson({ ok: true });
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  return adminEndpoint(request, async () => adminJson({ error: "Method not allowed" }, 405));
}
