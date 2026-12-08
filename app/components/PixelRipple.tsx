import { useEffect, useRef } from "react";
import { attachPixelRipple } from "~/lib/pixelRipple";

/** Drop inside a `.btn--primary`: a pixel ring spreads from where it is pressed. Decorative. */
export function PixelRipple() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => (ref.current ? attachPixelRipple(ref.current) : undefined), []);
  return <canvas ref={ref} className="pixel-ripple" aria-hidden="true" />;
}
