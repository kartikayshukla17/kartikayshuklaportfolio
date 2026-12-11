import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { AvatarSettings } from "~/lib/avatar";
import { avatarExtension, toAvatarImage } from "~/lib/avatarImage";
import { type AvatarOptionKey, optionValues, renderAvatar, stepOption } from "~/lib/avatarStyle";
import { HttpError } from "~/lib/observability/failure";
import { reportFailure } from "~/lib/sentry.client";
import { Avatar } from "./Avatar";
import { ChevronLeftIcon, ChevronRightIcon, PhotoUploadIcon, RefreshIcon } from "./icons";

const FEATURES: { key: AvatarOptionKey; label: string }[] = [
  { key: "hair", label: "Hair" },
  { key: "eyes", label: "Eyes" },
  { key: "mouth", label: "Mouth" },
  { key: "glasses", label: "Glasses" },
  { key: "clothingColor", label: "Clothing colour" },
];

/** Short is fine: the seed only has to differ from the last one, not be secret. */
const randomSeed = () => Math.random().toString(36).slice(2, 10);

const NOT_AN_IMAGE = "That file isn’t an image. Choose a JPG, PNG or WebP.";
// Only when the canvas can encode neither WebP nor JPEG.
const CANT_ENCODE = "This browser can’t prepare that photo. Try another browser.";
const UPLOAD_FAILED = "Couldn’t upload that photo. Try again.";
const REMOVE_FAILED = "Couldn’t remove that photo. Try again.";

/** The uploaded photo, for a finished profile only (the upload route refuses anyone else). */
export type PhotoControls = {
  image: string | null;
  userId: string;
  /** Called once the server has saved the change. */
  onChange(image: string | null): void;
  /** True while an upload or removal is in flight, false once it settles either way. */
  onBusyChange?(busy: boolean): void;
};

/**
 * The Pixel Art avatar at 96px, Shuffle (a new seed, every feature back to what it draws), and
 * previous / next for each feature. Controlled: the parent saves `value` with the profile.
 * The preview is decorative, so each change is also announced in words.
 *
 * With `photo`, also Upload a photo / Remove photo. Unlike the pixel avatar these save at once:
 * the browser crops and resizes to a 256×256 WebP (JPEG where it can't encode WebP), uploads it
 * straight to Vercel Blob, then PUTs the URL to /api/users/:id/photo. While a photo is set it's
 * what everyone sees, so the pixel-art controls step aside until it's removed.
 */
export function AvatarPicker({
  handle,
  value,
  onChange,
  photo,
}: {
  handle: string;
  value: AvatarSettings;
  onChange(next: AvatarSettings): void;
  photo?: PhotoControls;
}) {
  const labelId = useId();
  const key = JSON.stringify(value);
  // What the preview shows, so the first press steps from the face on screen.
  const shown = useMemo(() => renderAvatar(JSON.parse(key)).shown, [key]);
  const [announcement, setAnnouncement] = useState("");
  const [photoBusy, setPhotoBusy] = useState<"uploading" | "removing" | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadButtonRef = useRef<HTMLButtonElement>(null);
  const removeButtonRef = useRef<HTMLButtonElement>(null);
  // The pressed button is swapped for its opposite once the change lands; keep focus on that one.
  const moveFocus = useRef(false);
  const image = photo?.image ?? null;
  // Remounts the preview when the face changes (never on first render) so it can play its entrance.
  const faceKey = `${key}|${image ?? ""}`;
  const [lastFace, setLastFace] = useState(faceKey);
  const [swaps, setSwaps] = useState(0);
  if (faceKey !== lastFace) {
    setLastFace(faceKey);
    setSwaps((n) => n + 1);
  }

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (image ? removeButtonRef : uploadButtonRef).current?.focus();
  }, [image]);

  function shuffle() {
    onChange({ seed: randomSeed(), options: {} });
    setAnnouncement("New avatar");
  }

  function step(feature: AvatarOptionKey, label: string, dir: 1 | -1) {
    const next = stepOption(value, feature, shown[feature], dir);
    const picked = next.options[feature]?.[0] ?? null;
    const values = optionValues(feature);
    onChange(next);
    setAnnouncement(
      picked === null ? `${label}: none` : `${label}: ${values.indexOf(picked) + 1} of ${values.length}`,
    );
  }

  /** Tells the form too, so its Save waits for the photo route (see PhotoControls.onBusyChange). */
  function setBusy(state: "uploading" | "removing" | null) {
    setPhotoBusy(state);
    photo?.onBusyChange?.(state !== null);
  }

  async function uploadPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so choosing the same file again still fires a change
    if (!file || !photo) return;
    setPhotoError(null);
    setBusy("uploading");
    try {
      let encoded: Blob;
      try {
        encoded = await toAvatarImage(file);
      } catch (err) {
        setPhotoError(err instanceof Error && err.message === "not-an-image" ? NOT_AN_IMAGE : CANT_ENCODE);
        return;
      }
      // Loaded on demand: only someone actually uploading needs the Blob client.
      const { upload } = await import("@vercel/blob/client");
      const blob = await upload(`avatars/${photo.userId}.${avatarExtension(encoded.type)}`, encoded, {
        access: "public",
        handleUploadUrl: "/api/avatar/upload",
        contentType: encoded.type,
      });
      const res = await fetch(`/api/users/${photo.userId}/photo`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: blob.url }),
      });
      if (!res.ok) throw new HttpError(res.status, "photo save");
      moveFocus.current = true;
      photo.onChange(blob.url);
      setAnnouncement("Photo added");
    } catch (err) {
      reportFailure("avatar", err);
      setPhotoError(UPLOAD_FAILED);
    } finally {
      setBusy(null);
    }
  }

  async function removePhoto() {
    if (!photo) return;
    setPhotoError(null);
    setBusy("removing");
    try {
      const res = await fetch(`/api/users/${photo.userId}/photo`, { method: "DELETE" });
      if (!res.ok) throw new HttpError(res.status, "photo remove");
      moveFocus.current = true;
      photo.onChange(null);
      setAnnouncement("Photo removed");
    } catch (err) {
      reportFailure("avatar", err);
      setPhotoError(REMOVE_FAILED);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="avatar-picker" role="group" aria-labelledby={labelId}>
      <p id={labelId} className="avatar-picker__label">
        Avatar
      </p>
      <div className="avatar-picker__body">
        <div className="avatar-picker__preview">
          <div key={swaps} className="avatar-swap" data-swapped={swaps > 0 ? "" : undefined}>
            <Avatar handle={handle} avatar={key} image={image} size={96} />
          </div>
          {image ? (
            <button
              ref={removeButtonRef}
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={removePhoto}
              disabled={photoBusy !== null}
              aria-busy={photoBusy === "removing" || undefined}
            >
              {photoBusy === "removing" ? "Removing…" : "Remove photo"}
            </button>
          ) : (
            <>
              <button type="button" className="btn btn--secondary btn--sm" onClick={shuffle}>
                <RefreshIcon size={14} />
                Shuffle
              </button>
              {photo && (
                <>
                  <button
                    ref={uploadButtonRef}
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => fileRef.current?.click()}
                    disabled={photoBusy !== null}
                    aria-busy={photoBusy === "uploading" || undefined}
                  >
                    <PhotoUploadIcon size={14} />
                    {photoBusy === "uploading" ? "Uploading…" : "Upload a photo"}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" hidden onChange={uploadPhoto} />
                </>
              )}
            </>
          )}
        </div>
        {!image && (
          <ul className="avatar-picker__rows">
            {FEATURES.map(({ key: feature, label }) => {
              const name = label.toLowerCase();
              return (
                <li key={feature} className="avatar-picker__row">
                  <span className="avatar-picker__name">{label}</span>
                  {/* one stepper per feature: previous and next joined, so each row is one control */}
                  <span className="avatar-picker__stepper">
                    <button
                      type="button"
                      className="avatar-picker__step"
                      aria-label={`Previous ${name}`}
                      onClick={() => step(feature, label, -1)}
                    >
                      <ChevronLeftIcon size={14} />
                    </button>
                    <button
                      type="button"
                      className="avatar-picker__step"
                      aria-label={`Next ${name}`}
                      onClick={() => step(feature, label, 1)}
                    >
                      <ChevronRightIcon size={14} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {photo && (
        <p className="auth__error" role="alert">
          {photoError}
        </p>
      )}
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
