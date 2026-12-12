/** Uploaded photos are stored as one 256×256 image each. */
export const AVATAR_PX = 256;

/** The largest centred square in a `width`×`height` image, on whole pixels. */
export function squareCrop(width: number, height: number): { sx: number; sy: number; size: number } {
  const size = Math.min(width, height);
  return { sx: Math.floor((width - size) / 2), sy: Math.floor((height - size) / 2), size };
}

/**
 * File extension for the encodings the upload accepts (POST /api/avatar/upload): WebP, or JPEG
 * for browsers that can't encode WebP from a canvas (Safari). Null for anything else.
 */
export function avatarExtension(type: string): "webp" | "jpg" | null {
  if (type === "image/webp") return "webp";
  if (type === "image/jpeg") return "jpg";
  return null;
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
}

/**
 * Browser only. The canvas as WebP at 0.85, or as JPEG where the browser hands back something else
 * for WebP (Safari returns a PNG). The blob's `type` says which. Throws "encode-failed" when
 * neither works. Shared with post pictures (postImage.ts).
 */
export async function encodeWebpOrJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  const webp = await encode(canvas, "image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await encode(canvas, "image/jpeg");
  if (jpeg?.type === "image/jpeg") return jpeg;
  throw new Error("encode-failed");
}

/**
 * Browser only. Decodes `file`, crops it to a centred square and redraws it at 256×256 as WebP,
 * or as JPEG where the browser hands back something else for WebP (Safari returns a PNG). The
 * blob's `type` says which; name the upload with avatarExtension(blob.type). Throws "not-an-image"
 * when the file can't be decoded as one, and "encode-failed" when neither encoding works. Browser
 * globals are only touched inside the call, so importing this module from Node (the tests) is safe.
 */
export async function toAvatarImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("not-an-image");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("not-an-image");
  }

  try {
    const { sx, sy, size } = squareCrop(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_PX;
    canvas.height = AVATAR_PX;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("encode-failed");
    ctx.imageSmoothingQuality = "high";
    // Opaque white under the photo: JPEG has no alpha, and a transparent PNG's clear pixels would
    // otherwise encode as black. Done for WebP too, so a photo looks the same in either format.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, AVATAR_PX, AVATAR_PX);
    ctx.drawImage(bitmap, sx, sy, size, size, 0, 0, AVATAR_PX, AVATAR_PX);

    return await encodeWebpOrJpeg(canvas);
  } finally {
    bitmap.close();
  }
}
