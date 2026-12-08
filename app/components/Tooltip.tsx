import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/** Wait before the first tooltip, so passing the cursor over a control doesn't flash one. */
const OPEN_DELAY = 500;
/** After a tooltip closes, the next one within this window opens at once, with no animation. */
const WARM_WINDOW = 400;

// Shared by every tooltip on the page: moving from GitHub to LinkedIn should feel like one tooltip.
let openCount = 0;
let warmUntil = 0;
const isWarm = () => openCount > 0 || performance.now() < warmUntil;

type Props = {
  /** Visible text. The trigger keeps its own aria-label, so this is hidden from screen readers. */
  label: string;
  children: ReactNode;
  className?: string;
  /** `end` lines the tooltip up with the trigger’s right edge, for triggers near the page edge. */
  align?: "center" | "end";
  /** Stay open when the trigger is pressed, for buttons whose tooltip reports the result (Copied). */
  keepOnPress?: boolean;
};

export function Tooltip({ label, children, className, align = "center", keepOnPress = false }: Props) {
  const [open, setOpen] = useState(false);
  const [instant, setInstant] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isOpen = useRef(false);

  const show = useCallback((now: boolean) => {
    clearTimeout(timer.current);
    if (isOpen.current) return;
    const warm = isWarm();
    const reveal = () => {
      isOpen.current = true;
      openCount += 1;
      setInstant(warm);
      setOpen(true);
    };
    if (now || warm) reveal();
    else timer.current = setTimeout(reveal, OPEN_DELAY);
  }, []);

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    if (!isOpen.current) return;
    isOpen.current = false;
    openCount -= 1;
    warmUntil = performance.now() + WARM_WINDOW;
    setInstant(false);
    setOpen(false);
  }, []);

  // Escape dismisses without moving focus or the pointer (WCAG 1.4.13).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, hide]);

  useEffect(() => hide, [hide]);

  return (
    <span
      className={className ? `tip ${className}` : "tip"}
      data-align={align === "end" ? "end" : undefined}
      onPointerEnter={(e) => e.pointerType === "mouse" && show(false)}
      onPointerLeave={(e) => e.pointerType === "mouse" && hide()}
      onPointerDown={() => (keepOnPress ? show(true) : hide())}
      onFocus={(e) => e.target.matches(":focus-visible") && show(true)}
      onBlur={hide}
    >
      {children}
      <span className="tip__bubble" aria-hidden="true" data-open={open || undefined} data-instant={instant || undefined}>
        {label}
      </span>
    </span>
  );
}
