import { useEffect, useState } from "react";
import { HeartIcon } from "./icons";

type LikeState = { count: number; liked: boolean };

/**
 * The static HTML has no like count (the page is prerendered, the count isn't), so this starts
 * empty and fetches after the page appears. A click updates optimistically and rolls back if the
 * server call fails or the visitor is rate-limited.
 */
export function LikeButton({ slug }: { slug: string }) {
  const [state, setState] = useState<LikeState | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/posts/${slug}/like`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setState(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug]);

  async function toggle() {
    if (!state || pending) return;
    const previous = state;
    setState({ liked: !state.liked, count: state.count + (state.liked ? -1 : 1) });
    setPending(true);
    try {
      const res = await fetch(`/api/posts/${slug}/like`, { method: "POST" });
      if (!res.ok) throw new Error(`like failed: ${res.status}`);
      setState(await res.json());
    } catch {
      setState(previous);
    } finally {
      setPending(false);
    }
  }

  if (!state) return null;

  return (
    // aria-busy rather than disabled: toggle() already ignores clicks while pending, and disabled
    // would fade the button on every click.
    <button
      type="button"
      className="btn btn--secondary like"
      aria-pressed={state.liked}
      aria-busy={pending || undefined}
      onClick={toggle}
    >
      <HeartIcon filled={state.liked} />
      <span className="sr-only">Like</span>
      {state.count}
    </button>
  );
}
