import type { ComponentPropsWithRef } from "react";
import { PixelRipple } from "./PixelRipple";

// With ref: React 19 passes it as a prop, and the spread below puts it on the <button>.
type Props = ComponentPropsWithRef<"button"> & {
  /** A request is running: shows the progress cursor and tells assistive tech the button is busy. */
  busy?: boolean;
};

/**
 * The site's one primary button. The pixel hover and press come built in, so no button can
 * forget them. For a link styled as a primary button, use `.btn btn--primary` plus <PixelRipple />.
 */
export function PrimaryButton({ busy, className, children, type = "button", ...rest }: Props) {
  return (
    <button
      type={type}
      className={className ? `btn btn--primary ${className}` : "btn btn--primary"}
      aria-busy={busy || undefined}
      {...rest}
    >
      <PixelRipple />
      {children}
    </button>
  );
}
