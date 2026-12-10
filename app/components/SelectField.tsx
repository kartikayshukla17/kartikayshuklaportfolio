import type { SelectHTMLAttributes } from "react";
import { ChevronDown } from "./icons";

/**
 * A native <select> drawn as a .field: same box, text inset and height as the text inputs beside
 * it, with a Pikaicons chevron in place of the browser's arrow. While the empty "Choose one" option
 * is selected, the text is muted like a placeholder, so the prompt never reads as an answer.
 */
export function SelectField({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="select">
      <select className={className ? `field ${className}` : "field"} {...rest} />
      <ChevronDown />
    </span>
  );
}
