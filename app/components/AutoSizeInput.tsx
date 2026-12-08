import { useEffect, useRef, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value"> & { value: string };

/** An inline input that grows with its text, measured against a hidden mirror. */
export function AutoSizeInput({ value, placeholder, ...rest }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const mirrorRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const size = () => {
      const input = inputRef.current;
      const mirror = mirrorRef.current;
      if (!input || !mirror) return;
      input.style.width = `${Math.ceil(mirror.getBoundingClientRect().width + 14)}px`;
    };
    size();
    document.fonts?.ready.then(size);
  }, [value, placeholder]);

  return (
    <span className="grow">
      <input ref={inputRef} value={value} placeholder={placeholder} {...rest} />
      <span ref={mirrorRef} className="grow__mirror" aria-hidden="true">
        {value || placeholder}
      </span>
    </span>
  );
}
