/**
 * A button surface made of square pixels.
 *
 *  1. Rest: a plain button. The canvas is empty.
 *  2. Hover (mouse only): a faint mosaic fades in, each pixel a touch lighter or darker than the
 *     button, and pixels light up around the cursor with rings flowing outward through them.
 *  3. Press: the mosaic shows while a wave of pixels spreads from the press point and fades one by one.
 *
 * Framework-free: give it a canvas that sits inside the button, get back a cleanup function.
 * Hover and press pixels are light, like lit pixels, on both the light and dark orange.
 * Reduced motion leaves the button plain. The animation loop runs only while hover or a wave is live.
 */

const CELL = 5; // grid pitch in CSS px
const DOT = 4; // the square painted in each cell, leaving a 1px gutter between pixels

// rest
const MOSAIC_ALPHA = 0.085;

// hover
const HOVER_RADIUS = 34; // px: how far the lit patch reaches from the cursor
const HOVER_PEAK = 0.42;
const RING_WAVELENGTH = 13; // px between rings
const RING_SPEED = 26; // px per second, outward
const HOVER_FADE = 180; // ms to fade the patch in or out
const FOLLOW = 0.22; // share of the gap to the cursor closed each frame: a little lag, so it feels physical

// press
const PRESS_PEAK = 0.5;
const SPREAD = 0.5; // share of the duration the wave takes to cross the button
const LIFE = 0.42; // share of the duration each pixel stays lit after the wave reaches it
const JITTER = 0.12; // random extra delay per pixel, so they pop in unevenly

const MAX_ALPHA = 0.72;
const LIT = "#fff";

type Wave = { x: number; y: number; start: number; reach: number };

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Stable noise per cell, so every layer breaks up like dithering instead of smooth gradients. */
const noise = (i: number, j: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function attachPixelRipple(canvas: HTMLCanvasElement, { duration = 560 } = {}): () => void {
  const host = canvas.parentElement;
  const ctx = canvas.getContext("2d");
  if (!host || !ctx) return () => {};

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let cols = 0;
  let rows = 0;
  let raf = 0;

  let waves: Wave[] = [];
  let hovering = false;
  let hover = 0; // 0..1, eased in and out
  let lastFrame = 0;
  let target = { x: 0, y: 0 };
  let cursor = { x: 0, y: 0 };

  const fit = () => {
    const rect = host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    cols = Math.ceil(width / CELL);
    rows = Math.ceil(height / CELL);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const inset = (CELL - DOT) / 2;

  /** level 0..1: how present the texture is, so it fades in and out with hover and press */
  const drawMosaic = (level: number) => {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const n = noise(i + 17, j + 5) * 2 - 1; // -1..1: darker or lighter than the button
        if (Math.abs(n) < 0.15) continue;
        ctx.fillStyle = n > 0 ? "#fff" : "#000";
        ctx.globalAlpha = Math.abs(n) * MOSAIC_ALPHA * level;
        ctx.fillRect(i * CELL + inset, j * CELL + inset, DOT, DOT);
      }
    }
  };

  const draw = (now: number) => {
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, width, height);
    // the mosaic holds through most of a press, then reaches zero exactly as the wave ends
    let pressed = 0;
    for (const w of waves) pressed = Math.max(pressed, 1 - Math.min(1, (now - w.start) / duration) ** 2);
    const level = Math.max(hover, pressed);
    if (level <= 0.001) return;
    drawMosaic(level);

    ctx.fillStyle = LIT;
    const seconds = now / 1000;
    for (let j = 0; j < rows; j++) {
      const cy = j * CELL + CELL / 2;
      for (let i = 0; i < cols; i++) {
        const cx = i * CELL + CELL / 2;
        const n = noise(i, j);
        let alpha = 0;

        if (hover > 0.001) {
          const d = Math.hypot(cx - cursor.x, cy - cursor.y);
          const patch = Math.exp(-((d / HOVER_RADIUS) ** 2));
          if (patch > 0.02) {
            const ring = 0.5 + 0.5 * Math.cos(((d - RING_SPEED * seconds) / RING_WAVELENGTH) * Math.PI * 2);
            alpha += hover * patch * (0.45 + 0.55 * ring) * (0.4 + 0.6 * n) * HOVER_PEAK;
          }
        }

        for (const w of waves) {
          const t = (now - w.start) / duration;
          const d = Math.hypot(cx - w.x, cy - w.y);
          // when the wave reaches this pixel: eased so it leaves the press point fast
          const hit = SPREAD * (1 - (1 - d / w.reach) ** 2) + JITTER * n;
          const age = (t - hit) / LIFE;
          if (age >= 0 && age < 1) alpha += (1 - easeOut(age)) * (0.35 + 0.65 * n) * PRESS_PEAK;
        }

        if (alpha < 0.03) continue;
        ctx.globalAlpha = Math.min(MAX_ALPHA, alpha);
        ctx.fillRect(i * CELL + inset, j * CELL + inset, DOT, DOT);
      }
    }
    ctx.globalAlpha = 1;
  };

  const frame = (now: number) => {
    const dt = lastFrame ? now - lastFrame : 16;
    lastFrame = now;
    hover = Math.max(0, Math.min(1, hover + (hovering ? 1 : -1) * (dt / HOVER_FADE)));
    cursor.x += (target.x - cursor.x) * FOLLOW;
    cursor.y += (target.y - cursor.y) * FOLLOW;
    waves = waves.filter((w) => now - w.start < duration);

    draw(now);
    const live = hovering || hover > 0 || waves.length > 0;
    raf = live ? requestAnimationFrame(frame) : 0;
    if (!raf) lastFrame = 0;
  };

  const start = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };

  const local = (e: PointerEvent) => {
    const rect = host.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onEnter = (e: PointerEvent) => {
    if (reduceMotion.matches || e.pointerType !== "mouse") return;
    target = local(e);
    if (hover === 0) cursor = { ...target }; // appear under the cursor, don't slide in from the last spot
    hovering = true;
    start();
  };
  const onMove = (e: PointerEvent) => {
    if (hovering) target = local(e);
  };
  const onLeave = () => {
    hovering = false;
  };

  const onDown = (e: PointerEvent) => {
    if (reduceMotion.matches || e.button !== 0) return;
    const { x, y } = local(e);
    // distance to the furthest corner
    const reach = Math.max(Math.hypot(x, y), Math.hypot(width - x, y), Math.hypot(x, height - y), Math.hypot(width - x, height - y));
    waves.push({ x, y, start: performance.now(), reach });
    start();
  };

  // size the canvas; again whenever the button changes size (fonts, wrapping)
  const resize = new ResizeObserver(() => {
    fit();
    draw(performance.now());
  });
  resize.observe(host);

  host.addEventListener("pointerenter", onEnter);
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerleave", onLeave);
  host.addEventListener("pointerdown", onDown);
  return () => {
    resize.disconnect();
    host.removeEventListener("pointerenter", onEnter);
    host.removeEventListener("pointermove", onMove);
    host.removeEventListener("pointerleave", onLeave);
    host.removeEventListener("pointerdown", onDown);
    cancelAnimationFrame(raf);
  };
}
