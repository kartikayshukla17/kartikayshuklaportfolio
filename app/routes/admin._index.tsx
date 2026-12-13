import { redirect } from "react-router";
import type { Route } from "./+types/admin._index";
import { adminHeaders, adminMethodNotAllowed, requireAdmin } from "~/lib/admin.server";

// /admin has no page of its own: the admin goes on to the post list, anyone else gets the usual 404.
export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return redirect("/admin/posts", { headers: adminHeaders });
}

export function action({ request }: Route.ActionArgs) {
  return adminMethodNotAllowed(request);
}
