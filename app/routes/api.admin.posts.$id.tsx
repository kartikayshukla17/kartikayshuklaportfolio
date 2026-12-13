import type { Route } from "./+types/api.admin.posts.$id";
import type { PostFields } from "~/db/schema";
import { adminEndpoint, adminJson } from "~/lib/admin.server";
import { parseAutosaveBody } from "~/lib/autosaveBody";
import { autosavePost, deleteDraftPost } from "~/lib/posts.server";

export async function action({ request, params }: Route.ActionArgs) {
  return adminEndpoint(request, async () => {
    if (request.method === "DELETE") {
      const result = await deleteDraftPost(params.id);
      if (result === "not-found") return adminJson({ error: "Not found" }, 404);
      if (result === "published") return adminJson({ error: "A published post can't be deleted. Unpublish it first." }, 409);
      return adminJson({ ok: true });
    }
    if (request.method !== "PUT") return adminJson({ error: "Method not allowed" }, 405);

    const body = parseAutosaveBody(await request.json().catch(() => null));
    if (!body) return adminJson({ error: "Bad request" }, 400);

    const result = await autosavePost(params.id, body.fields as PostFields, body.draftVersion);
    if (result.kind === "not-found") return adminJson({ error: "Not found" }, 404);
    // The current copy goes back so the editor can tell its own lost-response write from someone else's.
    if (result.kind === "stale") {
      return adminJson({ error: "Edited somewhere else", draftVersion: result.draftVersion, draft: result.draft }, 409);
    }
    return adminJson({ draftVersion: result.draftVersion, slugProblem: result.slugProblem, coverProblem: result.coverProblem });
  });
}

// No GET: the editor's loader reads the post.
export async function loader({ request }: Route.LoaderArgs) {
  return adminEndpoint(request, async () => adminJson({ error: "Method not allowed" }, 405));
}
