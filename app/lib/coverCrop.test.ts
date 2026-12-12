import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clampView,
  fillScale,
  initialView,
  keyboardStep,
  panBy,
  setZoom,
  sourceRect,
  zoomOf,
  MAX_ZOOM,
} from "./coverCrop.ts";

// The frame is 1200×630 "frame units"; a view is the image's scale (frame units per source pixel)
// and the frame position of its top-left corner.

test("fill scale is the smallest scale at which the image covers the frame", () => {
  assert.equal(fillScale(2400, 1260), 0.5);
  assert.equal(fillScale(3000, 1000), 0.63); // limited by the height
  assert.equal(fillScale(600, 630), 2); // limited by the width
});

test("the first view fills the frame, centred", () => {
  assert.deepEqual(initialView(2400, 1260), { scale: 0.5, x: 0, y: 0 });
  assert.deepEqual(initialView(3000, 1000), { scale: 0.63, x: -345, y: 0 });
  assert.deepEqual(initialView(1200, 1260), { scale: 1, x: 0, y: -315 });
});

test("zoom runs from 1× the fill scale to 4×", () => {
  assert.equal(MAX_ZOOM, 4);
  const v = initialView(2400, 1260);
  assert.equal(zoomOf(v, 2400, 1260), 1);
  assert.equal(zoomOf({ ...v, scale: 1.5 }, 2400, 1260), 3);
});

test("clamping keeps the image covering the frame, and the scale in range", () => {
  // 2400×1260 at scale 1: image is 2400×1260 in the frame.
  assert.deepEqual(clampView({ scale: 1, x: 50, y: 10 }, 2400, 1260), { scale: 1, x: 0, y: 0 });
  assert.deepEqual(clampView({ scale: 1, x: -5000, y: -5000 }, 2400, 1260), { scale: 1, x: -1200, y: -630 });
  assert.deepEqual(clampView({ scale: 1, x: -300, y: -200 }, 2400, 1260), { scale: 1, x: -300, y: -200 });
  // below the fill scale: raised to it; above 4×: lowered to it.
  assert.deepEqual(clampView({ scale: 0.1, x: 0, y: 0 }, 2400, 1260), { scale: 0.5, x: 0, y: 0 });
  assert.deepEqual(clampView({ scale: 9, x: -9999, y: -9999 }, 2400, 1260), { scale: 2, x: -3600, y: -1890 });
});

test("panning moves the image by the pointer's distance and is clamped", () => {
  const v = { scale: 1, x: -300, y: -200 };
  assert.deepEqual(panBy(v, 40, -25, 2400, 1260), { scale: 1, x: -260, y: -225 });
  assert.deepEqual(panBy(v, 1000, 1000, 2400, 1260), { scale: 1, x: 0, y: 0 });
});

test("zooming keeps the frame point under the given spot where it was", () => {
  const v = { scale: 1, x: -300, y: -200 };
  // Point (600, 315) of the frame shows source (900, 515). After zooming to 2× it still does.
  assert.deepEqual(setZoom(v, 4, 600, 315, 2400, 1260), { scale: 2, x: -1200, y: -715 });
});

test("zooming out to the fill scale leaves no gap", () => {
  const v = { scale: 1, x: -1200, y: -630 };
  assert.deepEqual(setZoom(v, 1, 600, 315, 2400, 1260), { scale: 0.5, x: 0, y: 0 });
});

test("arrow keys move the image 20 units, Shift 100, in the direction pressed", () => {
  const v = { scale: 1, x: -300, y: -200 };
  assert.deepEqual(keyboardStep(v, "ArrowLeft", false, 2400, 1260), { scale: 1, x: -320, y: -200 });
  assert.deepEqual(keyboardStep(v, "ArrowRight", false, 2400, 1260), { scale: 1, x: -280, y: -200 });
  assert.deepEqual(keyboardStep(v, "ArrowUp", false, 2400, 1260), { scale: 1, x: -300, y: -220 });
  assert.deepEqual(keyboardStep(v, "ArrowDown", true, 2400, 1260), { scale: 1, x: -300, y: -100 });
  assert.deepEqual(keyboardStep({ scale: 1, x: 0, y: 0 }, "ArrowRight", false, 2400, 1260), { scale: 1, x: 0, y: 0 });
});

test("+ and - zoom by a quarter step around the frame centre; Shift makes it bigger", () => {
  const v = { scale: 1, x: -300, y: -200 };
  // Centre (600, 315) shows source (900, 515); scale 1 → 1.25.
  assert.deepEqual(keyboardStep(v, "+", false, 2400, 1260), { scale: 1.25, x: -525, y: -328.75 });
  assert.deepEqual(keyboardStep(v, "=", false, 2400, 1260), { scale: 1.25, x: -525, y: -328.75 });
  assert.deepEqual(keyboardStep({ scale: 1.25, x: -525, y: -328.75 }, "-", false, 2400, 1260), v);
  assert.equal(keyboardStep(v, "+", true, 2400, 1260)?.scale, 1.5);
  assert.deepEqual(keyboardStep(initialView(2400, 1260), "-", false, 2400, 1260), initialView(2400, 1260));
});

test("other keys do nothing", () => {
  assert.equal(keyboardStep({ scale: 1, x: 0, y: 0 }, "a", false, 2400, 1260), null);
  assert.equal(keyboardStep({ scale: 1, x: 0, y: 0 }, "Tab", false, 2400, 1260), null);
});

test("the source rectangle is what the frame shows, in source pixels", () => {
  assert.deepEqual(sourceRect(initialView(2400, 1260)), { sx: 0, sy: 0, sw: 2400, sh: 1260 });
  assert.deepEqual(sourceRect({ scale: 1, x: -300, y: -200 }), { sx: 300, sy: 200, sw: 1200, sh: 630 });
  assert.deepEqual(sourceRect({ scale: 2, x: -1200, y: -715 }), { sx: 600, sy: 357.5, sw: 600, sh: 315 });
  assert.deepEqual(sourceRect(initialView(3000, 1000)), { sx: 547.6190476190476, sy: 0, sw: 1904.7619047619048, sh: 1000 });
});
