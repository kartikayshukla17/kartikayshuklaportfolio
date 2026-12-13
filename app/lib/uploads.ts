/**
 * Post pictures: the rules the browser and the upload-token route share, so they can't disagree.
 * Pure and env-free (the markdown renderer reads sizes from paths with it too).
 */

/** What the browser encodes to, and the only types the token route lets through. */
export const ALLOWED_IMAGE_TYPES = ["image/webp", "image/jpeg"] as const;
/** The encoded file (not the original) may be this big. */
export const MAX_ENCODED_BYTES = 4 * 1024 * 1024;
/** An original bigger than this is refused before it's even decoded. */
export const MAX_SOURCE_BYTES = 5 * 1024 * 1024;
/** Pictures are shrunk to at most this wide. */
export const MAX_IMAGE_WIDTH = 2000;
const MAX_IMAGE_HEIGHT = 20000;

/** `width`×`height` shrunk to at most MAX_IMAGE_WIDTH wide, same ratio, never enlarged. */
export function fitWithin(width: number, height: number): { width: number; height: number } {
  if (width <= MAX_IMAGE_WIDTH) return { width, height };
  return { width: MAX_IMAGE_WIDTH, height: Math.max(1, Math.round((height * MAX_IMAGE_WIDTH) / width)) };
}

const DIMENSION = "[1-9][0-9]{0,4}";
const RANDOM = "[A-Za-z0-9]{8,}";
const EXTENSION = "(?:webp|jpg)";
// The size and random part of an inline file name. Blob's own limits aren't ours to rely on.
const INLINE_FILE = new RegExp(`^(${DIMENSION})x(${DIMENSION})-${RANDOM}\\.${EXTENSION}$`);

function sizeFromFile(file: string): { width: number; height: number } | null {
  const m = INLINE_FILE.exec(file);
  if (!m) return null;
  const width = Number(m[1]);
  const height = Number(m[2]);
  return width <= MAX_IMAGE_WIDTH && height <= MAX_IMAGE_HEIGHT ? { width, height } : null;
}

/** `posts/<postId>/<width>x<height>-<random>.webp|.jpg` */
export function inlineImagePathname(postId: string, width: number, height: number, random: string, ext: "webp" | "jpg"): string {
  return `posts/${postId}/${width}x${height}-${random}.${ext}`;
}

/** The cover is always cropped to this, and always JPEG. */
export const COVER_WIDTH = 1200;
export const COVER_HEIGHT = 630;
const COVER_FILE = new RegExp(`^cover-${COVER_WIDTH}x${COVER_HEIGHT}-${RANDOM}\\.jpg$`);

/** `posts/<postId>/cover-1200x630-<random>.jpg` */
export function coverPathname(postId: string, random: string): string {
  return `posts/${postId}/cover-${COVER_WIDTH}x${COVER_HEIGHT}-${random}.jpg`;
}

function fileInPostFolder(pathname: string, postId: string): string | null {
  if (!postId || postId.includes("/")) return null;
  const prefix = `posts/${postId}/`;
  return pathname.startsWith(prefix) ? pathname.slice(prefix.length) : null;
}

/** True for exactly the path coverPathname builds, for this post. */
export function isCoverPathname(pathname: string, postId: string): boolean {
  const file = fileInPostFolder(pathname, postId);
  return file !== null && COVER_FILE.test(file);
}

/**
 * True for a pathname the token route may sign for this post: an inline image (as
 * inlineImagePathname builds it) or the post's cover (coverPathname).
 */
export function isAllowedUploadPathname(pathname: string, postId: string): boolean {
  const file = fileInPostFolder(pathname, postId);
  return file !== null && (sizeFromFile(file) !== null || COVER_FILE.test(file));
}

/** True when `src` is https on exactly `host` with no credentials. A null host accepts nothing. */
export function isOnHost(src: string, host: string | null): boolean {
  if (!host) return false;
  try {
    const url = new URL(src);
    return url.protocol === "https:" && url.host === host && !url.username && !url.password;
  } catch {
    return false;
  }
}

/**
 * A cover URL this post may hold: https on exactly our Blob store's host (blobStoreHost in
 * auth.ts; null accepts nothing), no credentials or query, at this post's cover path.
 */
export function isOwnCoverUrl(value: unknown, postId: string, storeHost: string | null): value is string {
  if (!storeHost || typeof value !== "string" || value.length > 512) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.host !== storeHost || url.username || url.password || url.search || url.hash) return false;
  return isCoverPathname(url.pathname.slice(1), postId);
}

/** The size recorded in an inline image's URL, or null when the URL isn't one of ours. */
export function imageSizeFromUrl(src: string): { width: number; height: number } | null {
  let pathname: string;
  try {
    pathname = new URL(src).pathname;
  } catch {
    return null;
  }
  const m = /^\/posts\/[^/]+\/([^/]+)$/.exec(pathname);
  return m ? sizeFromFile(m[1]) : null;
}

/**
 * The checks made on a picked file before anything is decoded: an image (an empty type gets
 * through, since some browsers leave it blank for HEIC and the decode decides), and at most
 * MAX_SOURCE_BYTES. The message to show, or null.
 */
export function sourceFileProblem(file: { type: string; size: number }): string | null {
  if (file.type !== "" && !file.type.startsWith("image/")) return "That file isn’t an image";
  if (file.size > MAX_SOURCE_BYTES) return "That image is over 5 MB. Pick a smaller one";
  return null;
}

/** An image URL of this shape is the editor's "Uploading image…" placeholder, not a picture. */
export const UPLOAD_MARKER_URL_PREFIX = "#upload-";

export function isUploadMarkerUrl(url: string): boolean {
  return url.startsWith(UPLOAD_MARKER_URL_PREFIX);
}
