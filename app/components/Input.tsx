import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, useId } from "react";

type NativeProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "className">;

/**
 * A labelled text input drawn as a .field, with its hint and error wired to it.
 *
 * The label is always a real <label for>, so it names the input and widens its hit target;
 * `hideLabel` keeps it for screen readers only, for a field whose purpose the layout already
 * shows (a search box, an inline subscribe field). `hint` and `error` render under the field and
 * join its aria-describedby, in front of any ids passed in (such as a form-level error).
 * Passing `error` marks the field aria-invalid.
 *
 * Variants:
 * - `size`: "md" (40px, sits with the 36px buttons) or "sm" (32px, for dense rows).
 * - `leading`: a decorative icon at the start of the field. Hidden from screen readers; the label
 *   carries the meaning.
 * - `trailing`: one compact control at the end, normally an <InputAction>.
 *
 * `className` goes on the wrapper (for spacing such as "auth__field"); every other prop goes on
 * the <input>.
 */
export function Input({
  label,
  hideLabel = false,
  hint,
  error,
  size = "md",
  leading,
  trailing,
  className,
  id: idProp,
  "aria-describedby": describedBy,
  "aria-invalid": ariaInvalid,
  ...inputProps
}: NativeProps & {
  label: ReactNode;
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  size?: "md" | "sm";
  leading?: ReactNode;
  trailing?: ReactNode;
  className?: string;
}) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedByIds = [hint ? hintId : null, error ? errorId : null, describedBy].filter(Boolean).join(" ");

  return (
    <div className={className ? `input ${className}` : "input"} data-size={size === "md" ? undefined : size}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "input__label"}>
        {label}
      </label>
      <div
        className="input__control"
        data-leading={leading ? "" : undefined}
        data-trailing={trailing ? "" : undefined}
      >
        {leading && (
          <span className="input__leading" aria-hidden="true">
            {leading}
          </span>
        )}
        <input
          {...inputProps}
          id={id}
          className="field"
          aria-invalid={error ? true : ariaInvalid}
          aria-describedby={describedByIds || undefined}
        />
        {trailing && <span className="input__trailing">{trailing}</span>}
      </div>
      {hint && (
        <p id={hintId} className="input__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="input__error">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The icon button for Input's `trailing` slot: clear, show password, submit. It shows only an
 * icon, so `label` is required and becomes its accessible name. `type` defaults to "button", so
 * a clear or reveal never submits the form by accident; pass type="submit" for a submit arrow.
 */
export function InputAction({
  label,
  type = "button",
  className,
  ...buttonProps
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & { label: string }) {
  return (
    <button
      {...buttonProps}
      type={type}
      aria-label={label}
      className={className ? `input__action ${className}` : "input__action"}
    />
  );
}
