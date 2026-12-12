/**
 * The crop box's arithmetic, apart from the DOM so it can be tested. Everything is in "frame
 * units": the frame is 1200×630 whatever size it's drawn at. A view is the image's scale (frame
 * units per source pixel) and where its top-left corner sits in the frame (never positive: the
 * image always covers the frame).
 */
import { COVER_HEIGHT, COVER_WIDTH } from "./uploads.ts";

export type CropView = { scale: number; x: number; y: number };

/** The most the image can be zoomed in, as a multiple of the fill scale. */
export const MAX_ZOOM = 4;
/** Arrow keys move the image this far (frame units); with Shift, the large step. */
export const KEY_STEP = 20;
export const KEY_STEP_LARGE = 100;
/** `+` and `-` multiply the zoom by this; with Shift, the large factor. */
export const ZOOM_FACTOR = 1.25;
export const ZOOM_FACTOR_LARGE = 1.5;

/** The smallest scale at which a `width`×`height` image still covers the frame. */
export function fillScale(width: number, height: number): number {
  return Math.max(COVER_WIDTH / width, COVER_HEIGHT / height);
}

/** Position `scale` so the image covers the frame (clamps x and y). */
function place(scale: number, x: number, y: number, width: number, height: number): CropView {
  const clamp = (v: number, size: number, frame: number) => Math.min(0, Math.max(frame - size * scale, v));
  return { scale, x: clamp(x, width, COVER_WIDTH), y: clamp(y, height, COVER_HEIGHT) };
}

/** The first view: the image fills the frame, centred. */
export function initialView(width: number, height: number): CropView {
  const scale = fillScale(width, height);
  return place(scale, (COVER_WIDTH - width * scale) / 2, (COVER_HEIGHT - height * scale) / 2, width, height);
}

/** How far in the view is, from 1 (fill) to MAX_ZOOM. */
export function zoomOf(view: CropView, width: number, height: number): number {
  return view.scale / fillScale(width, height);
}

/** The view with its scale in range and its position such that no gap shows. */
export function clampView(view: CropView, width: number, height: number): CropView {
  const fill = fillScale(width, height);
  const scale = Math.min(fill * MAX_ZOOM, Math.max(fill, view.scale));
  return place(scale, view.x, view.y, width, height);
}

/** Dragged by (dx, dy) frame units. */
export function panBy(view: CropView, dx: number, dy: number, width: number, height: number): CropView {
  return place(view.scale, view.x + dx, view.y + dy, width, height);
}

/** Zoomed to `zoom` (1 = fill), keeping the source point under frame point (px, py) in place. */
export function setZoom(view: CropView, zoom: number, px: number, py: number, width: number, height: number): CropView {
  const fill = fillScale(width, height);
  const scale = Math.min(fill * MAX_ZOOM, Math.max(fill, zoom * fill));
  const ratio = scale / view.scale;
  return place(scale, px - (px - view.x) * ratio, py - (py - view.y) * ratio, width, height);
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** The view after a key press on the focused frame, or null when the key isn't one of ours. */
export function keyboardStep(view: CropView, key: string, shift: boolean, width: number, height: number): CropView | null {
  const arrow = ARROWS[key];
  if (arrow) {
    const step = shift ? KEY_STEP_LARGE : KEY_STEP;
    return panBy(view, arrow[0] * step, arrow[1] * step, width, height);
  }
  const factor = shift ? ZOOM_FACTOR_LARGE : ZOOM_FACTOR;
  const zoom = zoomOf(view, width, height);
  if (key === "+" || key === "=") return setZoom(view, zoom * factor, COVER_WIDTH / 2, COVER_HEIGHT / 2, width, height);
  if (key === "-" || key === "_") return setZoom(view, zoom / factor, COVER_WIDTH / 2, COVER_HEIGHT / 2, width, height);
  return null;
}

/** The part of the source image the frame shows: what to draw onto the 1200×630 canvas. */
export function sourceRect(view: CropView): { sx: number; sy: number; sw: number; sh: number } {
  return { sx: (0 - view.x) / view.scale, sy: (0 - view.y) / view.scale, sw: COVER_WIDTH / view.scale, sh: COVER_HEIGHT / view.scale };
}
