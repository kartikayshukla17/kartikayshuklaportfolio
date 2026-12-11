import { useEffect, useRef, useState } from "react";
import { HttpError } from "~/lib/observability/failure";
import { reportFailure } from "~/lib/sentry.client";
import { HeartIcon } from "./icons";

type LikeState = { count: number; liked: boolean };

const PARTICLES = 8;
const BURST_MS = 600; // a dot's flight, before its own ±20% and up to 60ms of delay

/**
 * Throws the eight dots out from the heart, each on its own vector, length, speed and size, so no
 * two likes spray the same way. Writes straight to the dots' styles: no render per particle.
 * data-bursting also springs the heart (app.css); it is cleared and set again with a reflow in
 * between, so a quick unlike-and-like replays it from the start.
 */
function burst(button: HTMLButtonElement, done: { current: number }) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const dots = button.querySelectorAll<HTMLElement>(".like__particles span");
  dots.forEach((dot, i) => {
    const angle = (i / dots.length) * 2 * Math.PI + (Math.random() - 0.5) * 0.6;
    const distance = 20 * (0.7 + Math.random() * 0.6);
    dot.style.setProperty("--px", `${(Math.cos(angle) * distance).toFixed(1)}px`);
    dot.style.setProperty("--py", `${(Math.sin(angle) * distance).toFixed(1)}px`);
    dot.style.setProperty("--pdur", `${Math.round(BURST_MS * (0.8 + Math.random() * 0.4))}ms`);
    dot.style.setProperty("--pdelay", `${Math.round(Math.random() * 60)}ms`);
    dot.style.setProperty("--p-end-scale", (0.4 + Math.random() * 0.4).toFixed(2));
    dot.style.setProperty("--psize", (0.8 + Math.random() * 0.5).toFixed(2));
  });
  delete button.dataset.bursting;
  void button.offsetWidth;
  button.dataset.bursting = "";
  clearTimeout(done.current);
  done.current = window.setTimeout(() => delete button.dataset.bursting, BURST_MS * 1.2 + 60);
}

/**
 * The static HTML has no like count (the page is prerendered, the count isn't), so the button is
 * there from the first paint with an empty count, which fades in once fetched. Rendering nothing
 * until then would drop the button in late and shove the author card and comments below it down.
 * A click updates optimistically and rolls back if the server call fails or the visitor is
 * rate-limited; one before the count arrives just waits for the server's answer.
 */
export function LikeButton({ slug }: { slug: string }) {
  const [state, setState] = useState<LikeState | null>(null);
  const [pending, setPending] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const burstDone = useRef(0);
  useEffect(() => () => clearTimeout(burstDone.current), []);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/posts/${slug}/like`)
      .then((res) => {
        if (!res.ok) throw new HttpError(res.status, "load likes");
        return res.json();
      })
      .then((data) => {
        // A click can land first: its answer is newer than this one.
        if (!cancelled) setState((s) => s ?? data);
      })
      .catch((err) => reportFailure("likes", err));
    return () => {
      cancelled = true;
    };
  }, [slug]);

  async function toggle() {
    if (pending) return;
    const previous = state;
    if (state) setState({ liked: !state.liked, count: state.count + (state.liked ? -1 : 1) });
    // Only a like celebrates; unliking just empties the heart.
    if (state && !state.liked && button.current) burst(button.current, burstDone);
    setPending(true);
    try {
      const res = await fetch(`/api/posts/${slug}/like`, { method: "POST" });
      if (!res.ok) throw new HttpError(res.status, "like");
      const next: LikeState = await res.json();
      setState(next);
      // Clicked before the count arrived: no optimistic heart, so the burst waits for the answer.
      if (!previous && next.liked && button.current) burst(button.current, burstDone);
    } catch (err) {
      reportFailure("likes", err);
      setState(previous);
    } finally {
      setPending(false);
    }
  }

  return (
    // aria-busy rather than disabled: toggle() already ignores clicks while pending, and disabled
    // would fade the button on every click.
    <button
      ref={button}
      type="button"
      className="btn btn--secondary like"
      aria-pressed={state?.liked ?? false}
      aria-busy={pending || !state || undefined}
      onClick={toggle}
    >
      <span className="like__icon">
        <HeartIcon />
        <span className="like__particles" aria-hidden="true">
          {Array.from({ length: PARTICLES }, (_, i) => (
            <span key={i} />
          ))}
        </span>
      </span>
      <span className="sr-only">Like</span> <span className="like__count">{state?.count}</span>
    </button>
  );
}
