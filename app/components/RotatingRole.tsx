import { useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * Each step changes one word, so every transition is a single flip. The last role is where it
 * lands: the rotation plays through once and stops there.
 */
const ROLES: [string, string][] = [
  ["full-stack", "developer"],
  ["full-stack", "engineer"],
  ["frontend", "engineer"],
  ["applied AI", "engineer"],
  ["design", "engineer"],
];
const LAST = ROLES.length - 1;

/** Read once by screen readers instead of the moving words. */
const SPOKEN = "full-stack developer and engineer, frontend engineer, applied AI engineer, design engineer";

const HOLD = 2600; // ms each role stays put
const EXIT = 1080; // ms until the outgoing word is removed; covers its letters (≤ 9 × 12ms + 840ms) and the width ease (1060ms)

// before hydration there is no layout to measure; useLayoutEffect would warn on the server
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function Letters({ text }: { text: string }) {
  return (
    <>
      {[...text].map((ch, i) => (
        <span className="role__char" style={{ "--i": i } as React.CSSProperties} key={i}>
          {ch === " " ? " " : ch}
        </span>
      ))}
    </>
  );
}

/** One word that rolls to its next value: old letters up and out, new letters up and in, width easing between them. */
function Slot({ word }: { word: string }) {
  const [shown, setShown] = useState({ word, prev: null as string | null, n: 0 });
  const slotRef = useRef<HTMLSpanElement>(null);
  const currentRef = useRef<HTMLSpanElement>(null);

  if (word !== shown.word) setShown((s) => ({ word, prev: s.word, n: s.n + 1 }));

  // ease the slot from the old word's width to the new one's. The outgoing word is still in
  // the DOM (absolutely positioned), so both widths are measured in the font as rendered now.
  useIsoLayoutEffect(() => {
    const slot = slotRef.current;
    const current = currentRef.current;
    const outgoing = slot?.querySelector<HTMLElement>(".role__word--out");
    if (!slot || !current || !outgoing) return;
    slot.style.width = `${outgoing.offsetWidth}px`;
    void slot.offsetWidth; // commit the start width so the change below transitions
    slot.style.width = `${current.offsetWidth}px`;
  }, [shown.n]);

  useEffect(() => {
    if (shown.prev === null) return;
    const t = setTimeout(() => {
      // hand the width back to the content so viewport font-size changes still fit
      if (slotRef.current) slotRef.current.style.width = "";
      setShown((s) => ({ ...s, prev: null }));
    }, EXIT);
    return () => clearTimeout(t);
  }, [shown.n, shown.prev]);

  return (
    <span className="role__slot" ref={slotRef}>
      {shown.prev !== null && (
        <span className="role__word role__word--out" key={`out-${shown.n}`}>
          <Letters text={shown.prev} />
        </span>
      )}
      <span className={shown.n > 0 ? "role__word role__word--in" : "role__word"} ref={currentRef} key={`in-${shown.n}`}>
        <Letters text={shown.word} />
      </span>
    </span>
  );
}

export function RotatingRole() {
  const [index, setIndex] = useState(0);
  const paused = useRef(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval>>(undefined);

  useEffect(() => {
    // no rotation to watch: go straight to where it would land
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setIndex(LAST);
    const heading = rootRef.current?.closest("h1");
    const pause = () => (paused.current = true);
    const resume = () => (paused.current = false);
    heading?.addEventListener("pointerenter", pause);
    heading?.addEventListener("pointerleave", resume);

    timerRef.current = setInterval(() => {
      if (paused.current || document.hidden) return;
      setIndex((i) => Math.min(i + 1, LAST));
    }, HOLD);

    return () => {
      clearInterval(timerRef.current);
      heading?.removeEventListener("pointerenter", pause);
      heading?.removeEventListener("pointerleave", resume);
    };
  }, []);

  // landed: nothing left to rotate
  useEffect(() => {
    if (index === LAST) clearInterval(timerRef.current);
  }, [index]);

  const [first, second] = ROLES[index];
  return (
    <span className="h1-role role" ref={rootRef}>
      <span className="sr-only">{SPOKEN}</span>
      <span aria-hidden="true">
        <Slot word={first} /> <Slot word={second} />
      </span>
    </span>
  );
}
