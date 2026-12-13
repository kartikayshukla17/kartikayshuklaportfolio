import type { Route } from "./+types/api.admin.posts.$id.discard";
import { adminEndpoint, adminJson } from "~/lib/admin.server";
import { discardPostChanges } from "~/lib/posts.server";

export async function action({ request, params }: Route.ActionArgs) {
  return adminEndpoint(request, async () => {
    if (request.method !== "POST") return adminJson({ error: "Method not allowed" }, 405);
    const result = await discardPostChanges(params.id);
    switch (result.kind) {
      case "not-found":
        return adminJson({ error: "Not found" }, 404);
      case "not-allowed":
        return adminJson({ error: result.reason }, 409);
      case "stale":
        return adminJson({ error: "Edited somewhere else" }, 409);
      case "discarded":
        return adminJson({ draft: result.draft, draftVersion: result.draftVersion });
    }
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  return adminEndpoint(request, async () => adminJson({ error: "Method not allowed" }, 405));
}
