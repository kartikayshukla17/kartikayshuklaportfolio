import type { InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "size"> & { value: string };

/**
 * An inline input that grows with its text. A hidden copy of the text shares the input's grid
 * cell and sets the cell's width, so layout keeps the two in step whenever the text, the font
 * (a web font arriving late), the zoom or the viewport changes. No measuring, no timing.
 */
export function AutoSizeInput({ value, placeholder, ...rest }: Props) {
  return (
    <span className="grow">
      {/* size=1 drops the input's built-in ~20-character width, so only the copy sets the cell */}
      <input value={value} placeholder={placeholder} size={1} {...rest} />
      <span className="grow__mirror" aria-hidden="true">
        {value || placeholder}
      </span>
    </span>
  );
}
