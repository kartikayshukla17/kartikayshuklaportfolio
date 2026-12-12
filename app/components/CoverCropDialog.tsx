import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { clampView, initialView, keyboardStep, MAX_ZOOM, panBy, setZoom, zoomOf, type CropView } from "~/lib/coverCrop";
import { COVER_HEIGHT, COVER_WIDTH } from "~/lib/uploads";
import { ConfirmDialog } from "./ConfirmDialog";

/** The picked picture: `url` shows it in the frame; width and height are its real size. */
export type CropImage = { url: string; width: number; height: number };

/**
 * The 1200×630 crop box in a dialog. The picture sits in a frame of the card's shape: drag it (one
 * finger works, via pointer capture), move it with the arrow keys, zoom with the slider or + and −.
 * All the arithmetic is in coverCrop.ts; this only turns events into it. "Use this crop" hands the
 * view to `onUse`, which renders and uploads it.
 */
export function CoverCropDialog({
  image,
  busy,
  error,
  onUse,
  onCancel,
  returnFocusRef,
}: {
  image: CropImage | null;
  busy: boolean;
  error: string | null;
  onUse(view: CropView): void;
  onCancel(): void;
  returnFocusRef: RefObject<HTMLElement | null>;
}) {
  const [view, setView] = useState<CropView | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const helpId = useId();
  const zoomId = useId();

  // Each picture starts filling the frame, centred.
  useEffect(() => {
    setView(image ? initialView(image.width, image.height) : null);
  }, [image]);

  const w = image?.width ?? 1;
  const h = image?.height ?? 1;

  /** Frame units per screen pixel: the frame is drawn at whatever width fits. */
  const unitsPerPixel = () => COVER_WIDTH / (frame.current?.getBoundingClientRect().width || COVER_WIDTH);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    // One pointer drags at a time: a second finger is ignored until the first lets go.
    if (busy || drag.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const last = drag.current;
    if (!last || last.id !== e.pointerId) return;
    const k = unitsPerPixel();
    const dx = (e.clientX - last.x) * k;
    const dy = (e.clientY - last.y) * k;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    // Functional update: two moves before a render must both count.
    setView((v) => (v ? panBy(v, dx, dy, w, h) : v));
  }
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!view || busy || e.ctrlKey || e.metaKey || e.altKey) return;
    const next = keyboardStep(view, e.key, e.shiftKey, w, h);
    if (!next) return;
    e.preventDefault();
    setView(next);
  }

  const zoom = view ? zoomOf(view, w, h) : 1;
  // The picture's box inside the frame, as percentages, so it follows the frame's drawn size.
  const style = view && {
    left: `${(view.x / COVER_WIDTH) * 100}%`,
    top: `${(view.y / COVER_HEIGHT) * 100}%`,
    width: `${((w * view.scale) / COVER_WIDTH) * 100}%`,
    height: `${((h * view.scale) / COVER_HEIGHT) * 100}%`,
  };

  return (
    <ConfirmDialog
      open={image !== null}
      title="Crop the cover"
      confirmLabel="Use this crop"
      busy={busy}
      error={error}
      onConfirm={() => view && onUse(clampView(view, w, h))}
      onClose={onCancel}
      returnFocusRef={returnFocusRef}
    >
      {image && view && (
        <div className="crop">
          <div
            ref={frame}
            className="crop__frame"
            role="group"
            tabIndex={0}
            aria-label="Cover crop area, 1200 by 630"
            aria-describedby={helpId}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            onKeyDown={onKeyDown}
          >
            <img className="crop__image" src={image.url} alt="" draggable={false} style={style ?? undefined} />
          </div>
          <p id={helpId} className="input__hint">
            Drag the picture to move it. With the box focused, the arrow keys move it (Shift for bigger steps) and + and − zoom.
          </p>
          <label className="input__label" htmlFor={zoomId}>
            Zoom
          </label>
          <input
            id={zoomId}
            className="crop__zoom"
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            disabled={busy}
            aria-valuetext={`${Math.round(zoom * 100)} percent`}
            onChange={(e) => setView(setZoom(view, Number(e.target.value), COVER_WIDTH / 2, COVER_HEIGHT / 2, w, h))}
          />
        </div>
      )}
    </ConfirmDialog>
  );
}
