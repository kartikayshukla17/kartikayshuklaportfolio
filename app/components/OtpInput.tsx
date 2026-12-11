import { Fragment, type InputHTMLAttributes, useEffect, useRef, useState } from "react";

type NativeProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "maxLength">;

/**
 * A one-time code drawn as separate slots, over one real input.
 *
 * The input is the only thing a browser, password manager or screen reader sees: it keeps
 * autocomplete="one-time-code" (iOS "From Messages", Chrome's SMS/email autofill), paste of a whole
 * code with spaces or dashes in it, the label and aria wiring. It sits invisibly over the slots, so
 * a click or tap anywhere on them focuses it. The slots are aria-hidden paint.
 *
 * The caret always sits after the last digit: editing is type and backspace, which is all a code needs.
 * `onComplete` fires when the reader's own typing or paste fills the last slot, not on mount or when
 * the parent sets the value. `shake` replays a short shake each time it changes to a new truthy value
 * (pass a count of failed attempts).
 *
 * Variants:
 * - `length`: how many characters the code has (6 by default).
 * - `groupSize`: how many slots sit between separators. Defaults to half the code, rounded up
 *   (6 → 3 + 3, 4 → 2 + 2); pass 0, or the length, for one unbroken row.
 * - `variant`: "boxed" (a bordered box per slot) or "underline" (a line under each slot, for a
 *   lighter form where the boxes would crowd it).
 */
export function OtpInput({
  value,
  onValueChange,
  onComplete,
  length = 6,
  groupSize = Math.ceil(length / 2),
  variant = "boxed",
  shake,
  className,
  onFocus,
  onBlur,
  ...inputProps
}: NativeProps & {
  value: string;
  onValueChange(value: string): void;
  onComplete?(value: string): void;
  length?: number;
  groupSize?: number;
  variant?: "boxed" | "underline";
  shake?: number;
}) {
  const [focused, setFocused] = useState(false);
  const slotsRef = useRef<HTMLDivElement>(null);
  const typedToFull = useRef(false);

  // Fire after the value has rendered, so the parent's submit handler reads the full code.
  useEffect(() => {
    if (typedToFull.current && value.length === length) {
      typedToFull.current = false;
      onComplete?.(value);
    }
  }, [value, length, onComplete]);

  useEffect(() => {
    const el = slotsRef.current;
    if (!shake || !el || typeof el.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-6px)" },
        { transform: "translateX(5px)" },
        { transform: "translateX(-3px)" },
        { transform: "translateX(2px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 360, easing: "cubic-bezier(.23, 1, .32, 1)" },
    );
  }, [shake]);

  function caretToEnd(input: HTMLInputElement) {
    const end = input.value.length;
    if (input.selectionStart !== end || input.selectionEnd !== end) input.setSelectionRange(end, end);
  }

  const active = focused && !inputProps.readOnly ? Math.min(value.length, length - 1) : -1;

  return (
    <div
      className={`otp${className ? ` ${className}` : ""}`}
      data-variant={variant === "boxed" ? undefined : variant}
      data-invalid={inputProps["aria-invalid"] || undefined}
    >
      <div ref={slotsRef} className="otp__slots" aria-hidden="true">
        {Array.from({ length }, (_, i) => {
          const char = value[i];
          return (
            <Fragment key={i}>
              {/* short groups (3 + 3) are easier to hold in your head while copying from the email */}
              {groupSize > 0 && i > 0 && i % groupSize === 0 && <span className="otp__sep" />}
              <span
                className="otp__slot"
                data-filled={char ? "" : undefined}
                data-active={i === active ? "" : undefined}
              >
                {/* keyed by the digit, so a new one fades in and a replaced one doesn't linger */}
                {char ? (
                  <span key={char} className="otp__char">
                    {char}
                  </span>
                ) : (
                  i === active && <span className="otp__caret" />
                )}
              </span>
            </Fragment>
          );
        })}
      </div>
      <input
        {...inputProps}
        className="otp__input"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        spellCheck={false}
        maxLength={length + 8 /* room for a pasted "123 456" or "123-456" before it is cleaned */}
        value={value}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, "").slice(0, length);
          typedToFull.current = next.length === length && value.length !== length;
          onValueChange(next);
        }}
        onFocus={(e) => {
          setFocused(true);
          caretToEnd(e.currentTarget);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        onSelect={(e) => caretToEnd(e.currentTarget)}
      />
    </div>
  );
}
