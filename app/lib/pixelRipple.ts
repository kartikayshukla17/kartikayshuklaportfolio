/**
 * A button surface made of square pixels.
 *
 *  1. Rest: a plain button. The canvas is empty.
 *  2. Hover (mouse only): a faint mosaic fades in, each pixel a touch lighter or darker than the
 *     button, and pixels light up around the cursor with rings flowing outward through them.
 *  3. Press: the mosaic shows while a wave of pixels spreads from the press point and fades one by one.
 *  4. Busy (aria-busy="true" on the button, as PrimaryButton sets it): the mosaic holds and a band of
 *     lit pixels sweeps across, left to right, again and again until the request ends.
 *  5. Drift (touch screens only, where hover never fires): while the button is on screen, the mosaic
 *     holds steady and a few lit pixels rise through it one cell at a time, each fading in and out on
 *     its own clock, so the surface is alive without a mouse and never blinks as a whole. It rises
 *     rather than sweeping sideways so it never reads as busy; it yields to busy and stops when disabled.
 *
 * Framework-free: give it a canvas that sits inside the button, get back a cleanup function.
 * Hover and press pixels are light, like lit pixels, on both the light and dark orange.
 * Reduced motion leaves the button plain. The animation loop runs only while hover, busy, a wave or
 * the drift on a visible button is live.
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

// busy
const BUSY_PERIOD = 1100; // ms for one sweep across the button
const BUSY_BAND = 14; // px: half-width of the lit band
const BUSY_PEAK = 0.5;
const BUSY_JITTER = 10; // px: per-pixel offset, so the band's edges break up like dithering
const BUSY_FADE = 180; // ms to fade in when the request starts and out when it ends

// drift (touch only)
const DRIFT_MOSAIC = 0.6; // the texture holds at this share of hover's while the drift runs
const DRIFT_FADE = 600; // ms to fade the whole drift in when it starts and out when it stops
const MOTE_DENSITY = 1 / 50; // lit pixels per grid cell: about five on a standard button
const MOTE_SPEED = 14; // px per second, upward: one cell step about every 360ms
const MOTE_LIFE_MIN = 1800; // ms
const MOTE_LIFE_MAX = 3200; // ms
const MOTE_PEAK = 0.36; // a touch under hover's 0.42
const MOTE_TRAIL = [0.4, 0.15]; // the two cells it just left, as a share of its own brightness

/** One lit pixel rising through the grid. It snaps to cells, so it steps like a pixel instead of gliding. */
type Mote = { col: number; y0: number; born: number; life: number };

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
  let busy = false;
  let busyLevel = 0; // 0..1, eased in and out
  let busyStart = 0;

  const touchOnly = window.matchMedia("(hover: none)");
  let onScreen = false;
  let drifting = false;
  let driftLevel = 0; // 0..1, eased in and out
  let motes: Mote[] = [];

  /** A new mote in a column no live mote is using, starting low so it has room to rise. */
  const spawn = (born: number): Mote => {
    const taken = new Set(motes.map((m) => m.col));
    let col = Math.floor(Math.random() * cols);
    for (let tries = 0; tries < 6 && taken.has(col); tries++) col = Math.floor(Math.random() * cols);
    return {
      col,
      y0: height * 0.45 + Math.random() * (height * 0.55 + CELL),
      born,
      life: MOTE_LIFE_MIN + Math.random() * (MOTE_LIFE_MAX - MOTE_LIFE_MIN),
    };
  };

  /** Keep the mote count matched to the button's size, replacing any that have run out. */
  const tendMotes = (now: number) => {
    motes = motes.filter((m) => now - m.born < m.life);
    // nothing to place until the button has been measured
    const want = drifting && cols > 0 ? Math.max(3, Math.round(cols * rows * MOTE_DENSITY)) : 0;
    // a first batch starts mid-flight, at different ages, so the motes don't all rise in step
    const first = motes.length === 0;
    while (motes.length < want) {
      const m = spawn(now);
      if (first) m.born = now - Math.random() * m.life * 0.8;
      motes.push(m);
    }
  };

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
    const level = Math.max(hover, pressed, busyLevel, driftLevel * DRIFT_MOSAIC);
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

        if (busyLevel > 0.001) {
          // the band enters fully off the left edge and leaves fully off the right before repeating
          const sweep = ((now - busyStart) % BUSY_PERIOD) / BUSY_PERIOD;
          const at = -BUSY_BAND * 2 + sweep * (width + BUSY_BAND * 4);
          const d = cx + (n - 0.5) * BUSY_JITTER - at;
          const band = Math.exp(-((d / BUSY_BAND) ** 2));
          if (band > 0.02) alpha += busyLevel * band * (0.35 + 0.65 * n) * BUSY_PEAK;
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

    if (driftLevel > 0.001) {
      for (const m of motes) {
        const age = (now - m.born) / m.life;
        if (age < 0 || age >= 1) continue;
        // a sine over its life: each mote eases in and out alone, so the drift as a whole never blinks
        const bright = driftLevel * Math.sin(age * Math.PI) * MOTE_PEAK;
        const row = Math.floor((m.y0 - MOTE_SPEED * (now - m.born) / 1000) / CELL);
        for (let k = 0; k <= MOTE_TRAIL.length; k++) {
          const r = row + k; // the trail sits in the cells below, the ones it just left
          if (r < 0 || r >= rows) continue;
          const a = bright * (k === 0 ? 1 : MOTE_TRAIL[k - 1]);
          if (a < 0.03) continue;
          ctx.globalAlpha = Math.min(MAX_ALPHA, a);
          ctx.fillRect(m.col * CELL + inset, r * CELL + inset, DOT, DOT);
        }
      }
    }
    ctx.globalAlpha = 1;
  };

  const frame = (now: number) => {
    const dt = lastFrame ? now - lastFrame : 16;
    lastFrame = now;
    hover = Math.max(0, Math.min(1, hover + (hovering ? 1 : -1) * (dt / HOVER_FADE)));
    busyLevel = Math.max(0, Math.min(1, busyLevel + (busy ? 1 : -1) * (dt / BUSY_FADE)));
    driftLevel = Math.max(0, Math.min(1, driftLevel + (drifting ? 1 : -1) * (dt / DRIFT_FADE)));
    if (drifting) tendMotes(now);
    else if (driftLevel === 0) motes = [];
    cursor.x += (target.x - cursor.x) * FOLLOW;
    cursor.y += (target.y - cursor.y) * FOLLOW;
    waves = waves.filter((w) => now - w.start < duration);

    draw(now);
    const live = hovering || hover > 0 || busy || busyLevel > 0 || drifting || driftLevel > 0 || waves.length > 0;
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

  const syncDrift = () => {
    const next =
      touchOnly.matches && onScreen && !busy && !reduceMotion.matches && !host.hasAttribute("disabled");
    if (next === drifting) return;
    drifting = next;
    start();
  };

  const syncBusy = () => {
    const next = host.getAttribute("aria-busy") === "true" && !reduceMotion.matches;
    if (next !== busy) {
      busy = next;
      // a fresh sweep from the left each time a request starts, unless the last one is still fading
      if (busy && busyLevel === 0) busyStart = performance.now();
      start();
    }
    syncDrift();
  };
  const stateWatch = new MutationObserver(syncBusy);
  stateWatch.observe(host, { attributes: true, attributeFilter: ["aria-busy", "disabled"] });
  syncBusy();

  // drift only while on screen, so a button scrolled away costs no frames
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    syncDrift();
  });
  visibility.observe(host);
  touchOnly.addEventListener("change", syncDrift);
  reduceMotion.addEventListener("change", syncBusy);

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
    stateWatch.disconnect();
    visibility.disconnect();
    touchOnly.removeEventListener("change", syncDrift);
    reduceMotion.removeEventListener("change", syncBusy);
    host.removeEventListener("pointerenter", onEnter);
    host.removeEventListener("pointermove", onMove);
    host.removeEventListener("pointerleave", onLeave);
    host.removeEventListener("pointerdown", onDown);
    cancelAnimationFrame(raf);
  };
}
