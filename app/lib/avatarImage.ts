/** Uploaded photos are stored as one 256×256 WebP each. */
export const AVATAR_PX = 256;

/** The largest centred square in a `width`×`height` image, on whole pixels. */
export function squareCrop(width: number, height: number): { sx: number; sy: number; size: number } {
  const size = Math.min(width, height);
  return { sx: Math.floor((width - size) / 2), sy: Math.floor((height - size) / 2), size };
}

/**
 * Browser only. Decodes `file`, crops it to a centred square and redraws it as a 256×256 WebP.
 * Throws "not-an-image" when the file can't be decoded as one, and "encode-failed" when the
 * browser can't produce a WebP (the upload only accepts image/webp). Browser globals are only
 * touched inside the call, so importing this module from Node (the tests) is safe.
 */
export async function toAvatarWebp(file: File): Promise<Blob> {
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
    ctx.drawImage(bitmap, sx, sy, size, size, 0, 0, AVATAR_PX, AVATAR_PX);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
    // A browser that can't encode WebP hands back a PNG instead, which the upload would refuse.
    if (!blob || blob.type !== "image/webp") throw new Error("encode-failed");
    return blob;
  } finally {
    bitmap.close();
  }
}
