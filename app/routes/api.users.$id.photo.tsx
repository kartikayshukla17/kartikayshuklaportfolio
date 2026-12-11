import type { Route } from "./+types/api.users.$id.photo";
import { getDb } from "~/db/client";
import { isAdminEmail, isOwnAvatarUrl } from "~/lib/auth";
import { getAuth } from "~/lib/auth.server";
import { ourBlobHost, removeUserPhoto, setUserPhoto } from "~/lib/userPhoto.server";

/**
 * A reader's uploaded photo. PUT `{ url }` saves a photo they just uploaded (their own account
 * only, profile finished, and the URL must be one of their own uploads to our Blob store, whose
 * host comes from BLOB_READ_WRITE_TOKEN); the old blob, if any, is deleted. DELETE clears it and
 * deletes the blob — their own, or anyone's for Kartikay (the server checks ADMIN_EMAIL). Blob
 * deletes are best effort: the photo is cleared even if Blob is down.
 */
export async function action({ request, params }: Route.ActionArgs) {
  if (request.method !== "PUT" && request.method !== "DELETE") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in first" }, { status: 401 });
  const own = session.user.id === params.id;

  if (request.method === "PUT") {
    if (!own) return Response.json({ error: "Not allowed" }, { status: 403 });
    if ((session.user as { profileComplete?: boolean }).profileComplete !== true) {
      return Response.json({ error: "Finish your profile first" }, { status: 403 });
    }
    const body = await request.json().catch(() => null);
    const url: unknown = body?.url;
    if (!isOwnAvatarUrl(url, params.id, ourBlobHost())) {
      return Response.json({ error: "Not a photo upload" }, { status: 400 });
    }

    await setUserPhoto(getDb(), params.id, url);
    return Response.json({ ok: true, image: url });
  }

  if (!own && !isAdminEmail(session.user.email, process.env.ADMIN_EMAIL)) {
    return Response.json({ error: "Not allowed" }, { status: 403 });
  }
  await removeUserPhoto(getDb(), params.id);
  return Response.json({ ok: true, image: null });
}
