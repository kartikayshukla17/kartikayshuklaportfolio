import { isAdminEmail } from "~/lib/auth";
import { getAuth } from "~/lib/auth.server";

const NO_STORE = { "Cache-Control": "private, no-store" };

/** True when the request carries the admin's session. */
export async function isAdminRequest(request: Request): Promise<boolean> {
  const session = await getAuth().api.getSession({ headers: request.headers });
  return !!session && isAdminEmail(session.user.email, process.env.ADMIN_EMAIL);
}

/** A 404 that says nothing about whether the route exists, and is never cached. */
export function adminNotFound(): Response {
  return new Response("Not Found", { status: 404, headers: NO_STORE });
}

/** The one admin check for every `/admin/*` route and `/api/admin/*` endpoint: throws a 404 for anyone else. */
export async function requireAdmin(request: Request): Promise<void> {
  if (!(await isAdminRequest(request))) throw adminNotFound();
}

/** Headers for every admin response, success included. */
export const adminHeaders = NO_STORE;
