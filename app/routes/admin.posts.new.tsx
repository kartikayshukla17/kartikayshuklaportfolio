import { redirect } from "react-router";
import type { Route } from "./+types/admin.posts.new";
import { adminHeaders, adminNotFound, requireAdmin } from "~/lib/admin.server";
import { isSameOrigin } from "~/lib/sameOrigin";
import { createDraftPost } from "~/lib/posts.server";

// Action only: there's nothing to show here, so a GET is a 404 like any unknown page.
export async function loader() {
  throw adminNotFound();
}

export async function action({ request }: Route.ActionArgs) {
  if (!isSameOrigin(request)) throw adminNotFound();
  await requireAdmin(request);
  if (request.method !== "POST") throw adminNotFound();
  const id = await createDraftPost();
  return redirect(`/admin/posts/${id}`, { headers: adminHeaders });
}
