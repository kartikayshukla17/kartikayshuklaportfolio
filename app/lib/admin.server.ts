import * as Sentry from "@sentry/react-router";
import { isAdminEmail } from "~/lib/auth";
import { getAuth } from "~/lib/auth.server";
import { isSameOrigin } from "~/lib/sameOrigin";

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

/** A JSON response for an admin endpoint: `private, no-store`, errors included. */
export function adminJson(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

/**
 * Runs an admin endpoint: a request from another origin or from anyone but the admin gets the 404,
 * then the handler. Everything, the session lookup included, sits inside the try, so an uncaught
 * error becomes a 500 that is still `private, no-store`, instead of one with no headers.
 */
export async function adminEndpoint(request: Request, handler: () => Promise<Response>): Promise<Response> {
  try {
    if (!isSameOrigin(request)) return adminNotFound();
    await requireAdmin(request);
    return await handler();
  } catch (err) {
    if (err instanceof Response) throw err;
    Sentry.captureException(err, { tags: { area: "admin-posts" } });
    return adminJson({ error: "Something went wrong" }, 500);
  }
}

/** For a route that has a loader but no action (or the reverse): the admin gets a 405, anyone else the 404. */
export function adminMethodNotAllowed(request: Request): Promise<Response> {
  return adminEndpoint(request, async () => adminJson({ error: "Method not allowed" }, 405));
}
