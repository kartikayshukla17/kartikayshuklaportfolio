import { useEffect } from "react";

const MIN_MS = 260;
const MAX_MS = 560;
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/**
 * A short, fixed-feel glide. Native smooth scrolling stretches with distance (a second or more
 * on a long page) and starts slowly; this one moves immediately, eases out, and is done in at
 * most MAX_MS. Any wheel, touch, pointer press or key input hands control straight back to the reader.
 */
function glideTo(target: HTMLElement): void {
  const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const maxY = document.documentElement.scrollHeight - innerHeight;
  const from = scrollY;
  const to = Math.min(maxY, Math.max(0, target.getBoundingClientRect().top + from - pad));
  const distance = to - from;
  if (Math.abs(distance) < 1) return;
  const duration = Math.min(MAX_MS, MIN_MS + Math.abs(distance) / 10);

  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const t of ["wheel", "touchstart", "pointerdown", "keydown"]) removeEventListener(t, stop);
  };
  for (const t of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(t, stop, { passive: true });

  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    scrollTo(0, from + distance * easeOutCubic(t));
    if (t < 1) frame = requestAnimationFrame(step);
    else stop();
  };
  frame = requestAnimationFrame(step);
}

/**
 * In-page anchor links glide to their target (jump instantly under reduced motion).
 * Keyboard activation moves focus to the first control in the target.
 */
export function useInPageScroll() {
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute("href")!.slice(1);
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      e.preventDefault();
      if (reduce.matches) target.scrollIntoView({ block: "start" });
      else glideTo(target);
      history.replaceState(history.state, "", `#${id}`);
      if (e.detail === 0) {
        const first = target.querySelector<HTMLElement>(
          'input:not([type="hidden"]):not(.botcheck), a[href], button',
        );
        first?.focus({ preventScroll: true });
      }
    };

    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
}
