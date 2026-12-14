import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { navItems } from "~/data/site";
import { useActiveSection } from "~/hooks/useActiveSection";
import { useCurrentHeading } from "~/hooks/useCurrentHeading";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const sectionIds = navItems.map((n) => n.id);
const noSections: string[] = []; // one array, so the observer isn't rebuilt every render

/**
 * A pill at the bottom of the screen: a ring that fills as the page scrolls, and the
 * section being read. It hides while the intro is on screen.
 *
 * Visual only (aria-hidden, no pointer events). The masthead nav already marks the current
 * section with aria-current for assistive tech, so announcing every change while someone
 * scrolls would only add noise. html has scroll-padding-bottom so focus never lands under it.
 *
 * On phones it shows only while the page is moving (data-scrolling, cleared after IDLE), so it
 * never sits on the text being read, and it hides while a form field has focus (app.css).
 *
 * A page with no nav sections (a blog post) passes `headings` instead: a selector for the
 * headings that mark its sections, so the pill names the one being read, and `intro` for the
 * stretch above the first. Long headings are cut short with an ellipsis (app.css); the full text
 * is the heading on the page, which is also what assistive tech navigates by.
 */
const IDLE = 1100; // ms of stillness before the phone pill fades
// ms a section must stay current before the pill names it: scrolling quickly past three headings
// shows one change, not three names flickering by
const DWELL = 160;

/** `value` once it has held still for `ms`; until then, the last value that did. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (Object.is(value, settled)) return;
    const t = window.setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, settled, ms]);
  return settled;
}

export function ScrollProgress({ headings, intro = "" }: { headings?: string; intro?: string } = {}) {
  const active = useActiveSection(headings ? noSections : sectionIds);
  const heading = useCurrentHeading(headings, intro);
  const label = useSettled(heading ?? navItems.find((n) => n.id === active)?.label ?? "", DWELL);
  // The name being replaced, kept on screen while it leaves; cleared when its exit ends.
  const [leaving, setLeaving] = useState<string | null>(null);
  const [prevLabel, setPrevLabel] = useState(label);
  // Set once per name, not cleared with `leaving`: changing a running animation's delay would jump it.
  const [replacing, setReplacing] = useState(false);
  if (prevLabel !== label) {
    setPrevLabel(label);
    setLeaving(prevLabel || null);
    setReplacing(!!prevLabel);
  }
  const ring = useRef<SVGCircleElement>(null);
  const slot = useRef<HTMLSpanElement>(null);
  const lastLabel = useRef("");
  const pill = useRef<HTMLDivElement>(null);

  // Progress straight onto the ring, once per frame, without a React render per scroll.
  useEffect(() => {
    let frame = 0;
    let idle = 0;
    let lastY = window.scrollY;
    const paint = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      ring.current?.setAttribute("stroke-dashoffset", String(1 - p));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(paint);
      const el = pill.current;
      if (!el) return;
      el.dataset.scrolling = "";
      // which way the names roll: up the pill when reading on, down it when going back
      const y = window.scrollY;
      if (y !== lastY) el.dataset.dir = y < lastY ? "up" : "down";
      lastY = y;
      clearTimeout(idle);
      idle = window.setTimeout(() => delete el.dataset.scrolling, IDLE);
    };
    paint();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(idle);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // The label's box eases to the new word's width instead of snapping.
  useIsoLayoutEffect(() => {
    const el = slot.current;
    if (!el || !label) return;
    const word = el.firstElementChild as HTMLElement | null;
    if (!word) return;
    const next = word.offsetWidth;
    if (!lastLabel.current) {
      el.style.transition = "none";
      el.style.width = `${next}px`;
      void el.offsetWidth;
      el.style.transition = "";
    } else {
      el.style.width = `${next}px`;
    }
    lastLabel.current = label;
    // The name can widen after it was measured: Figtree loads with display=swap, so a name that
    // arrived in the fallback font grows when the web font lands (slow in in-app browsers), and
    // the reader's text size can change. Follow the word's own box so the pill never falls short.
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      el.style.width = `${word.offsetWidth}px`;
    });
    ro.observe(word);
    return () => ro.disconnect();
  }, [label]);

  return (
    <div className="progress" ref={pill} aria-hidden="true" data-visible={label ? "" : undefined}>
      <svg className="progress__ring" viewBox="0 0 16 16" width="16" height="16">
        <circle cx="8" cy="8" r="6.25" pathLength={1} className="progress__track" />
        <circle
          ref={ring}
          cx="8"
          cy="8"
          r="6.25"
          pathLength={1}
          strokeDasharray="1"
          strokeDashoffset="1"
          className="progress__fill"
        />
      </svg>
      <span className="progress__slot" ref={slot}>
        {/* keyed so each new section name enters fresh; first, because the width is measured from it */}
        <span className="progress__label" key={label} data-replacing={replacing ? "" : undefined}>
          {label || " "}
        </span>
        {leaving && (
          <span
            className="progress__label progress__label--out"
            key={`out:${leaving}`}
            onAnimationEnd={() => setLeaving(null)}
          >
            {leaving}
          </span>
        )}
      </span>
    </div>
  );
}
