import { useEffect, useLayoutEffect, useRef } from "react";
import { navItems } from "~/data/site";
import { useActiveSection } from "~/hooks/useActiveSection";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const sectionIds = navItems.map((n) => n.id);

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
 * `label` overrides the home page's section-tracking label for pages with no nav sections to
 * track (e.g. a blog post) — a fixed label that's always visible rather than one gated on the
 * active section being non-empty.
 */
const IDLE = 1100; // ms of stillness before the phone pill fades

export function ScrollProgress({ label: fixedLabel }: { label?: string } = {}) {
  const active = useActiveSection(sectionIds);
  const label = fixedLabel ?? navItems.find((n) => n.id === active)?.label ?? "";
  const ring = useRef<SVGCircleElement>(null);
  const slot = useRef<HTMLSpanElement>(null);
  const lastLabel = useRef("");
  const pill = useRef<HTMLDivElement>(null);

  // Progress straight onto the ring, once per frame, without a React render per scroll.
  useEffect(() => {
    let frame = 0;
    let idle = 0;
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
        {/* keyed so each new section name enters fresh */}
        <span className="progress__label" key={label}>
          {label || " "}
        </span>
      </span>
    </div>
  );
}
