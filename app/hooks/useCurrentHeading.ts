import { useEffect, useState } from "react";
import { currentHeading } from "~/lib/currentHeading";

/**
 * The name of the section being read, on a page whose sections are marked only by headings (a
 * blog post): the text of the last heading to pass 45% of the way down the viewport (the line the
 * home page's sections use), or `intro` above the first. A heading can carry data-progress-label
 * for a shorter name than its text. Null when no `selector` is given.
 *
 * Read on scroll, once per frame, rather than with an IntersectionObserver: a heading is one line
 * tall and a fast scroll can carry it past an observer's band without it ever being reported.
 */
export function useCurrentHeading(selector: string | undefined, intro: string): string | null {
  const [label, setLabel] = useState<string | null>(selector ? intro : null);

  useEffect(() => {
    if (!selector) return;
    const headings = [...document.querySelectorAll<HTMLElement>(selector)];
    const names = headings.map((h) => h.dataset.progressLabel ?? h.textContent?.trim() ?? "");
    let frame = 0;
    const read = () => {
      frame = 0;
      const tops = headings.map((h) => h.getBoundingClientRect().top);
      const i = currentHeading(tops, window.innerHeight * 0.45);
      setLabel(i === -1 ? intro : names[i]);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [selector, intro]);

  return label;
}
