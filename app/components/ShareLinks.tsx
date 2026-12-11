import { useEffect, useRef, useState } from "react";
import { shareLinks } from "~/lib/share";
import { trackEvent } from "~/lib/umami";
import { CopiedIcon, LinkIcon, LinkedInIcon, XIcon } from "./icons";
import { Tooltip } from "./Tooltip";

type CopyState = "idle" | "copied" | "failed";

const TOOLTIP: Record<CopyState, string> = {
  idle: "Copy link",
  copied: "Copied",
  failed: "Couldn’t copy. Use the address bar",
};

const ANNOUNCE: Record<CopyState, string> = {
  idle: "",
  copied: "Link copied",
  failed: "Couldn’t copy the link. Copy it from the address bar.",
};

/**
 * Share on X and LinkedIn, and copy the link, drawn as the intro's GitHub and LinkedIn icon links:
 * the same 36px box, hover, press and tooltip. X and LinkedIn open the network's composer in a new
 * tab with the post in it. Copy link swaps its icon for a tick, as the email pill's copy button does,
 * and says so to screen readers. The last tooltip lines up with its right edge, on the column's edge.
 * Each button counts a `share` event for the post (`slug`); Copy counts only when the copy worked.
 */
export function ShareLinks({ url, title, slug }: { url: string; title: string; slug: string }) {
  const links = shareLinks(url, title);
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    let next: CopyState = "copied";
    try {
      await navigator.clipboard.writeText(links.copy);
      trackEvent("share", { post: slug, network: "copy" });
    } catch {
      next = "failed";
    }
    setState(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  };

  return (
    <div className="share">
      <Tooltip label="Share on X">
        <a
          className="icon-link"
          href={links.x}
          target="_blank"
          rel="noreferrer"
          aria-label="Share on X"
          onClick={() => trackEvent("share", { post: slug, network: "x" })}
        >
          <XIcon />
        </a>
      </Tooltip>
      {/* end-aligned like Copy link: centred, its hidden bubble ran past a phone's right edge and
          widened the page, so it slid sideways after a pinch-zoom */}
      <Tooltip label="Share on LinkedIn" align="end">
        <a
          className="icon-link"
          href={links.linkedin}
          target="_blank"
          rel="noreferrer"
          aria-label="Share on LinkedIn"
          onClick={() => trackEvent("share", { post: slug, network: "linkedin" })}
        >
          <LinkedInIcon />
        </a>
      </Tooltip>
      <Tooltip label={TOOLTIP[state]} align="end" keepOnPress>
        <button type="button" className="icon-link share__copy" aria-label="Copy link" data-state={state} onClick={copy}>
          <LinkIcon />
          <CopiedIcon />
        </button>
      </Tooltip>
      <span className="sr-only" aria-live="polite">
        {ANNOUNCE[state]}
      </span>
    </div>
  );
}
