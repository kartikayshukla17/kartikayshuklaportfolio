import { useEffect, useState } from "react";

const HOLD = 2000; // ms each line holds before the next one takes over

/**
 * A loading line that shimmers while it waits and, if the wait runs on, swaps to the next state:
 * the old line rises out as the new one rises in from below (app.css, .think). It stops on the
 * last state rather than cycling, so a long wait ends on "Still loading…", not a loop.
 *
 * Every state sits, invisible, in one grid cell, so the box is as wide as the longest from the
 * start and never resizes mid-swap. Screen readers get the first state once, as plain text: the
 * shimmer copy and the swaps are decoration and would only repeat it.
 */
export function ThinkingLine({ states }: { states: readonly string[] }) {
  const [index, setIndex] = useState(0);
  // The line being replaced, kept while it leaves; cleared when its exit ends.
  const [leaving, setLeaving] = useState<string | null>(null);

  useEffect(() => {
    if (index >= states.length - 1) return;
    const t = window.setTimeout(() => {
      setLeaving(states[index]);
      setIndex(index + 1);
    }, HOLD);
    return () => clearTimeout(t);
  }, [index, states]);

  const text = states[index];
  return (
    <span className="think">
      <span className="sr-only">{states[0]}</span>
      <span className="think__sizers" aria-hidden="true">
        {states.map((s) => (
          <span key={s}>{s}</span>
        ))}
      </span>
      <span
        className="think__text"
        key={text}
        data-text={text}
        data-entering={index > 0 ? "" : undefined}
        aria-hidden="true"
      >
        {text}
      </span>
      {leaving && (
        <span
          className="think__text think__text--out"
          key={`out:${leaving}`}
          data-text={leaving}
          aria-hidden="true"
          // its own exit, not the shimmer (which never ends) on ::before
          onAnimationEnd={(e) => e.animationName === "think-out" && setLeaving(null)}
        >
          {leaving}
        </span>
      )}
    </span>
  );
}
