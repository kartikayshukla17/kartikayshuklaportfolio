import type { Route } from "./+types/api.admin.posts.by-slug.$slug";
import { adminEndpoint, adminJson } from "~/lib/admin.server";
import { getPostIdBySlug } from "~/lib/posts.server";

/** The editor's id for a post, for the Edit link on the post page. A 404 for anyone but the admin. */
export async function loader({ request, params }: Route.LoaderArgs) {
  return adminEndpoint(request, async () => {
    const id = await getPostIdBySlug(params.slug);
    return id ? adminJson({ id }) : adminJson({ error: "Not found" }, 404);
  });
}
