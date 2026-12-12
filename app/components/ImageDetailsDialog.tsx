import { useEffect, useId, useState, type RefObject } from "react";
import type { UploadedImage } from "~/hooks/useImageUploads";
import { ConfirmDialog } from "./ConfirmDialog";
import { Input } from "./Input";

/**
 * Asks for the alt text (required) and a caption (optional) of a picture that just uploaded. Esc,
 * Cancel and the close button all cancel, which removes the picture's marker from the post. Focus
 * starts in the alt field, and goes back to the post text afterwards.
 */
export function ImageDetailsDialog({
  image,
  onConfirm,
  onCancel,
  returnFocusRef,
}: {
  image: UploadedImage | null;
  onConfirm(alt: string, caption: string): void;
  onCancel(): void;
  returnFocusRef: RefObject<HTMLElement | null>;
}) {
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string | null>(null);
  const altId = useId();

  // Each picture starts with empty fields.
  useEffect(() => {
    setAlt("");
    setCaption("");
    setError(null);
  }, [image?.id]);

  function confirm() {
    if (!alt.trim()) {
      setError("Describe the image for people who can’t see it.");
      document.getElementById(altId)?.focus();
      return;
    }
    onConfirm(alt, caption);
  }

  return (
    <ConfirmDialog
      open={image !== null}
      title="Add the image"
      confirmLabel="Add image"
      onConfirm={confirm}
      onClose={onCancel}
      returnFocusRef={returnFocusRef}
    >
      {image && <img className="imgdlg__preview" src={image.url} alt="" />}
      <form
        className="imgdlg__fields"
        onSubmit={(e) => {
          e.preventDefault();
          confirm();
        }}
      >
        <Input
          id={altId}
          label="Alt text"
          data-autofocus
          value={alt}
          onChange={(e) => {
            setAlt(e.target.value);
            setError(null);
          }}
          hint="Required. What the image shows, for screen readers."
          error={error}
          autoComplete="off"
        />
        <Input label="Caption" value={caption} onChange={(e) => setCaption(e.target.value)} hint="Optional. Shown under the image." autoComplete="off" />
        <button type="submit" hidden />
      </form>
    </ConfirmDialog>
  );
}
