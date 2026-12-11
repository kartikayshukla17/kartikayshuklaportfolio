import * as Sentry from "@sentry/react-router";
import { type HandleUploadBody, handleUpload } from "@vercel/blob/client";
import type { Route } from "./+types/api.avatar.upload";
import { getAuth } from "~/lib/auth.server";

class UploadRefused extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/**
 * Hands the browser a short-lived token to upload its photo straight to Vercel Blob. Only a
 * signed-in reader with a finished profile gets one, for one 256×256 WebP or JPEG (the fallback
 * where the browser can't encode WebP; ≤ 200 KB) at `avatars/<their id>.webp` or `.jpg` (Blob
 * adds a random suffix). The upload itself doesn't change the
 * profile: the browser then sends the URL to PUT /api/users/:id/photo, which saves it. No
 * onUploadCompleted, so Blob never needs to call back (it can't reach localhost anyway).
 */
export async function action({ request }: Route.ActionArgs) {
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });

  const body = (await request.json().catch(() => null)) as HandleUploadBody | null;
  if (!body) return Response.json({ error: "Bad request" }, { status: 400 });

  try {
    const result = await handleUpload({
      request,
      body,
      onBeforeGenerateToken: async (pathname) => {
        const session = await getAuth().api.getSession({ headers: request.headers });
        if (!session) throw new UploadRefused("Sign in first", 401);
        if ((session.user as { profileComplete?: boolean }).profileComplete !== true) {
          throw new UploadRefused("Finish your profile first", 403);
        }
        const allowed = [`avatars/${session.user.id}.webp`, `avatars/${session.user.id}.jpg`];
        if (!allowed.includes(pathname)) throw new UploadRefused("Not allowed", 403);
        return {
          allowedContentTypes: ["image/webp", "image/jpeg"],
          maximumSizeInBytes: 200 * 1024,
          addRandomSuffix: true,
        };
      },
    });
    return Response.json(result);
  } catch (err) {
    if (err instanceof UploadRefused) return Response.json({ error: err.message }, { status: err.status });
    console.error("Avatar upload token failed", err);
    Sentry.captureException(err, { tags: { area: "avatar" } });
    return Response.json({ error: "Upload failed" }, { status: 400 });
  }
}
