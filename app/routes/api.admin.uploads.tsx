import * as Sentry from "@sentry/react-router";
import { type HandleUploadBody, handleUpload } from "@vercel/blob/client";
import type { Route } from "./+types/api.admin.uploads";
import { adminEndpoint, adminJson } from "~/lib/admin.server";
import { getPostForAdmin } from "~/lib/posts.server";
import { ALLOWED_IMAGE_TYPES, isAllowedUploadPathname, isCoverPathname, MAX_ENCODED_BYTES } from "~/lib/uploads";

class UploadRefused extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/**
 * Hands the admin's browser a short-lived token to upload a post picture straight to Vercel Blob.
 * Anyone else gets the 404 every admin endpoint gives. The pathname must be one of the patterns in
 * uploads.ts for a post that exists; the file must be WebP or JPEG, at most 4 MB (the encoded
 * file, not the 5 MB original). The random part is already in the path, so Blob adds none. No
 * onUploadCompleted, so Blob never calls back and the only event this route sees is the token
 * request; the editor puts the URL in the post itself.
 */
export async function action({ request }: Route.ActionArgs) {
  return adminEndpoint(request, async () => {
    if (request.method !== "POST") return adminJson({ error: "Method not allowed" }, 405);
    const body = (await request.json().catch(() => null)) as HandleUploadBody | null;
    if (!body) return adminJson({ error: "Bad request" }, 400);
    try {
      const result = await handleUpload({
        request,
        body,
        onBeforeGenerateToken: async (pathname) => {
          const postId = pathname.split("/")[1] ?? "";
          if (!isAllowedUploadPathname(pathname, postId)) throw new UploadRefused("Not allowed", 403);
          if (!(await getPostForAdmin(postId))) throw new UploadRefused("Not allowed", 403);
          return {
            // A cover is always the JPEG the crop box encodes; inline pictures may be WebP too.
            allowedContentTypes: isCoverPathname(pathname, postId) ? ["image/jpeg"] : [...ALLOWED_IMAGE_TYPES],
            maximumSizeInBytes: MAX_ENCODED_BYTES,
            addRandomSuffix: false,
          };
        },
      });
      return adminJson(result);
    } catch (err) {
      if (err instanceof UploadRefused) return adminJson({ error: err.message }, err.status);
      console.error("Post image upload token failed", err);
      Sentry.captureException(err, { tags: { area: "admin-uploads" } });
      return adminJson({ error: "Upload failed" }, 400);
    }
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  return adminEndpoint(request, async () => adminJson({ error: "Method not allowed" }, 405));
}
