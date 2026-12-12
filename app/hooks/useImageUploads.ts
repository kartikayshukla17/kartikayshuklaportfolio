import { useCallback, useRef, useState } from "react";
import { insertUploadMarker, removeUploadMarker, resolveUploadMarker, type TextEdit } from "~/lib/editorText";
import { PostImageError, toPostImage } from "~/lib/postImage";
import { reportFailure } from "~/lib/sentry.client";
import { inlineImagePathname, sourceFileProblem } from "~/lib/uploads";

/** Changes the body through the editor: `edit` gets the current text and selection, returns null for "nothing to do". */
export type EditBody = (edit: (text: string, start: number, end: number) => TextEdit | null, options?: { focus?: boolean }) => void;

export type UploadedImage = { id: string; url: string };

export const UPLOAD_FAILED = "Couldn’t upload that image. Try again.";
const ALPHANUMERIC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** 12 random letters and digits for the file name (Blob adds no suffix of its own). */
export function randomName(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => ALPHANUMERIC[b % ALPHANUMERIC.length]).join("");
}

/** Uploads `blob` to Vercel Blob at `path` through the admin token route; resolves to its public URL. */
export async function uploadToBlob(path: string, blob: Blob): Promise<string> {
  // Loaded on demand: only someone adding a picture needs the Blob client.
  const { upload } = await import("@vercel/blob/client");
  const stored = await upload(path, blob, { access: "public", handleUploadUrl: "/api/admin/uploads", contentType: blob.type });
  return stored.url;
}

/**
 * Pictures going into a post: for each file, checks it, puts an "Uploading image…" marker at the
 * cursor, shrinks and uploads it, then queues it for the alt-text dialog (`current`). `confirm`
 * swaps the marker for the image; `cancel` removes it. A failure removes the marker and sets
 * `error`. Each upload has its own marker id, so several can run while the writer keeps typing.
 */
export function useImageUploads(postId: string, editBody: EditBody) {
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(0);
  const [ready, setReady] = useState<UploadedImage[]>([]);
  const editRef = useRef(editBody);
  editRef.current = editBody;

  const run = useCallback(
    async (file: File) => {
      const problem = sourceFileProblem(file);
      if (problem) {
        setError(problem);
        return;
      }
      const id = crypto.randomUUID().slice(0, 8);
      editRef.current((text, start, end) => insertUploadMarker(text, start, end, id));
      setUploading((n) => n + 1);
      try {
        const { blob, width, height } = await toPostImage(file);
        const path = inlineImagePathname(postId, width, height, randomName(), blob.type === "image/webp" ? "webp" : "jpg");
        const url = await uploadToBlob(path, blob);
        setReady((queue) => [...queue, { id, url }]);
      } catch (err) {
        editRef.current((text, start, end) => removeUploadMarker(text, id, start, end), { focus: false });
        if (err instanceof PostImageError) {
          setError(err.message);
        } else {
          reportFailure("post-image", err);
          setError(UPLOAD_FAILED);
        }
      } finally {
        setUploading((n) => n - 1);
      }
    },
    [postId],
  );

  /** Image files from a picker, a paste or a drop; anything else is ignored. */
  const addFiles = useCallback(
    (files: Iterable<File>) => {
      setError(null);
      for (const file of files) void run(file);
    },
    [run],
  );

  const current = ready[0] ?? null;

  const confirm = useCallback(
    (alt: string, caption: string) => {
      if (!current) return;
      setReady((queue) => queue.slice(1));
      editRef.current((text, start, end) => resolveUploadMarker(text, current.id, alt, caption, current.url, start, end));
    },
    [current],
  );

  const cancel = useCallback(() => {
    if (!current) return;
    setReady((queue) => queue.slice(1));
    editRef.current((text, start, end) => removeUploadMarker(text, current.id, start, end));
  }, [current]);

  return { addFiles, uploading, error, clearError: () => setError(null), current, confirm, cancel };
}
