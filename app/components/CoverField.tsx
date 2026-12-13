import { useCallback, useEffect, useId, useRef, useState } from "react";
import { randomName, UPLOAD_FAILED, uploadToBlob } from "~/hooks/useImageUploads";
import { sourceRect, type CropView } from "~/lib/coverCrop";
import { decodeImage, PostImageError, type Decoded } from "~/lib/postImage";
import { reportFailure } from "~/lib/sentry.client";
import { COVER_HEIGHT, COVER_WIDTH, coverPathname, MAX_ENCODED_BYTES, sourceFileProblem } from "~/lib/uploads";
import { CoverCropDialog, type CropImage } from "./CoverCropDialog";
import { PhotoUploadIcon } from "./icons";
import { Input } from "./Input";

export type Cover = { url: string | null; alt: string };

type Picked = { decoded: Decoded; image: CropImage };

/** The device couldn't encode: reported to Sentry, unlike a too-big result, which is the writer's to fix. */
class EncodeFailure extends Error {}

/** The picked picture drawn through the crop onto a 1200×630 canvas, as a JPEG at quality 0.85. */
async function renderCover(decoded: Decoded, view: CropView): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = COVER_WIDTH;
  canvas.height = COVER_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new EncodeFailure("2d canvas context unavailable");
  ctx.imageSmoothingQuality = "high";
  // Opaque white under it: JPEG has no alpha, and clear pixels would encode as black.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, COVER_WIDTH, COVER_HEIGHT);
  const { sx, sy, sw, sh } = sourceRect(view);
  ctx.drawImage(decoded.source, sx, sy, sw, sh, 0, 0, COVER_WIDTH, COVER_HEIGHT);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new EncodeFailure("canvas.toBlob returned null");
  if (blob.size > MAX_ENCODED_BYTES) throw new PostImageError("That cover is over 4 MB after cropping. Pick a smaller image");
  return blob;
}

/**
 * The cover row of the editor: a small preview, Choose/Change and Remove, and the alt text beside
 * it. Choosing opens the crop box (CoverCropDialog); "Use this crop" uploads a 1200×630 JPEG and
 * sets the cover, which autosave stores. The cover is only for the link-preview image: it is not
 * shown on the post page or in lists. `problem` is the publish or autosave complaint, if any.
 */
export function CoverField({
  postId,
  cover,
  onChange,
  onBlur,
  problem,
  altProblem,
}: {
  postId: string;
  cover: Cover;
  onChange(next: Cover): void;
  onBlur(): void;
  problem?: string;
  altProblem?: string;
}) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const labelId = useId();

  const release = useCallback((p: Picked | null) => {
    if (!p) return;
    p.decoded.close();
    URL.revokeObjectURL(p.image.url);
  }, []);
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  useEffect(() => () => release(pickedRef.current), [release]);

  async function onFile(file: File) {
    setFieldError(null);
    const bad = sourceFileProblem(file);
    if (bad) return setFieldError(bad);
    try {
      const decoded = await decodeImage(file);
      setPicked({ decoded, image: { url: URL.createObjectURL(file), width: decoded.width, height: decoded.height } });
      setDialogError(null);
    } catch (err) {
      if (err instanceof PostImageError) setFieldError(err.message);
      else {
        reportFailure("post-cover", err);
        setFieldError("Couldn’t read that image");
      }
    }
  }

  function close() {
    release(picked);
    setPicked(null);
    setDialogError(null);
  }

  async function use(view: CropView) {
    if (!picked) return;
    setBusy(true);
    setDialogError(null);
    try {
      const blob = await renderCover(picked.decoded, view);
      const url = await uploadToBlob(coverPathname(postId, randomName()), blob);
      onChange({ ...cover, url });
      close();
    } catch (err) {
      if (err instanceof PostImageError) setDialogError(err.message);
      else {
        reportFailure("post-cover", err);
        setDialogError(err instanceof EncodeFailure ? "Couldn’t prepare that image" : UPLOAD_FAILED);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cover">
      <div className="cover__media" role="group" aria-labelledby={labelId}>
        <span className="input__label" id={labelId}>
          Cover
        </span>
        <div className="cover__thumb" data-empty={cover.url ? undefined : ""}>
          {cover.url ? <img src={cover.url} alt="" width={COVER_WIDTH} height={COVER_HEIGHT} /> : <span>No cover</span>}
        </div>
        <div className="cover__actions">
          <button ref={choose} type="button" className="btn btn--secondary btn--sm" onClick={() => input.current?.click()}>
            <PhotoUploadIcon size={14} />
            {cover.url ? "Change cover" : "Add cover"}
          </button>
          {cover.url && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => onChange({ url: null, alt: "" })}
            >
              Remove
            </button>
          )}
          <input
            ref={input}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // so choosing the same file again still fires a change
              if (file) void onFile(file);
            }}
          />
        </div>
      </div>
      <div className="cover__alt">
        <Input
          label="Cover alt text"
          value={cover.alt}
          disabled={!cover.url}
          onChange={(e) => onChange({ ...cover, alt: e.target.value })}
          onBlur={onBlur}
          autoComplete="off"
          hint="The cover only appears in link previews on LinkedIn, X and the like, not on the post. Required with a cover."
          error={altProblem}
        />
        {(fieldError || problem) && (
          <p className="auth__error" role="alert">
            {fieldError ?? problem}
          </p>
        )}
      </div>
      <CoverCropDialog image={picked?.image ?? null} busy={busy} error={dialogError} onUse={(v) => void use(v)} onCancel={close} returnFocusRef={choose} />
    </div>
  );
}
