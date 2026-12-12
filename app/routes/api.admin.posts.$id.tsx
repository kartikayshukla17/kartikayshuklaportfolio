import type { Route } from "./+types/api.admin.posts.$id";
import type { PostFields } from "~/db/schema";
import { adminHeaders, requireAdmin } from "~/lib/admin.server";
import { parseAutosaveBody } from "~/lib/autosaveBody";
import { autosavePost } from "~/lib/posts.server";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: adminHeaders });

export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);
  if (request.method !== "PUT") return json({ error: "Method not allowed" }, 405);

  const body = parseAutosaveBody(await request.json().catch(() => null));
  if (!body) return json({ error: "Bad request" }, 400);

  const result = await autosavePost(params.id, body.fields as PostFields, body.draftVersion);
  if (result.kind === "not-found") return json({ error: "Not found" }, 404);
  // The current copy goes back so the editor can tell its own lost-response write from someone else's.
  if (result.kind === "stale") {
    return json({ error: "Edited somewhere else", draftVersion: result.draftVersion, draft: result.draft }, 409);
  }
  return json({ draftVersion: result.draftVersion, slugProblem: result.slugProblem });
}

// No GET: the editor's loader reads the post.
export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return json({ error: "Method not allowed" }, 405);
}
