import { encodeWebpOrJpeg } from "./avatarImage";
import { fitWithin, MAX_ENCODED_BYTES, sourceFileProblem } from "./uploads";

/** What went wrong turning a picked file into an upload; `message` is what the editor shows. */
export class PostImageError extends Error {}

export type Decoded = { source: CanvasImageSource; width: number; height: number; close(): void };

/** createImageBitmap first; a browser that can't (older Safari, HEIC in some) may still draw it from an <img>. */
export async function decodeImage(file: File): Promise<Decoded> {
  try {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    // fall through to <img>
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error("empty");
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new PostImageError("This image format isn’t supported");
  }
}

/**
 * Browser only. The pre-upload checks (an image, at most 5 MB, before anything is decoded), then
 * shrinks to at most 2000px wide (never enlarges) and encodes WebP at 0.85, JPEG where the
 * browser can't. Throws PostImageError with a message fit to show.
 */
export async function toPostImage(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const problem = sourceFileProblem(file);
  if (problem) throw new PostImageError(problem);

  const decoded = await decodeImage(file);
  try {
    const { width, height } = fitWithin(decoded.width, decoded.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new PostImageError("Couldn’t prepare that image");
    ctx.imageSmoothingQuality = "high";
    // Opaque white under it: JPEG has no alpha, and clear pixels would encode as black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(decoded.source, 0, 0, width, height);
    let blob: Blob;
    try {
      blob = await encodeWebpOrJpeg(canvas);
    } catch {
      throw new PostImageError("Couldn’t prepare that image");
    }
    if (blob.size > MAX_ENCODED_BYTES) throw new PostImageError("That image is still over 4 MB after shrinking. Pick a smaller one");
    return { blob, width, height };
  } finally {
    decoded.close();
  }
}
