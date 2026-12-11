import { useEffect, useRef, useState } from "react";
import { CopiedIcon, CopyIcon } from "./icons";
import { Tooltip } from "./Tooltip";

type CopyState = "idle" | "copied" | "failed";

const TOOLTIP: Record<CopyState, string> = {
  idle: "Copy email",
  copied: "Copied",
  failed: "Couldn’t copy. Address selected",
};

const ANNOUNCE: Record<CopyState, string> = {
  idle: "",
  copied: "Email address copied",
  failed: "Couldn’t copy. The address is selected, so you can copy it yourself.",
};

/** The address as a mailto link, with a copy button beside it in one pill. */
export function Email({ email }: { email: string }) {
  const [state, setState] = useState<CopyState>("idle");
  const linkRef = useRef<HTMLAnchorElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const settle = (next: CopyState) => {
    setState(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      settle("copied");
    } catch {
      // Clipboard blocked: select the address so it can be copied by hand
      const link = linkRef.current;
      const selection = window.getSelection();
      if (link && selection) {
        const range = document.createRange();
        range.selectNodeContents(link);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      settle("failed");
    }
  };

  return (
    <div className="email">
      <a ref={linkRef} className="email__link" href={`mailto:${email}`}>
        {email}
      </a>
      {/* end-aligned: the copy button ends the row, and a centred bubble ran past a 320px phone's
          edge, widening the page even while hidden */}
      <Tooltip label={TOOLTIP[state]} align="end" keepOnPress>
        <button
          type="button"
          className="email__copy"
          aria-label="Copy email address"
          data-state={state}
          onClick={copy}
        >
          <CopyIcon />
          <CopiedIcon />
        </button>
      </Tooltip>
      <span className="sr-only" aria-live="polite">
        {ANNOUNCE[state]}
      </span>
    </div>
  );
}
