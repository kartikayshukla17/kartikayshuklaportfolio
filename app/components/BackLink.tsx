import { useEffect, useState } from "react";
import { sameSiteReferrer } from "~/lib/backLink";

/**
 * The "← …" link at the top of a secondary page. The prerendered HTML links to `fallback`; once in
 * the browser, if a page on this site sent the reader here, it becomes "← Back" to that page, and a
 * plain click goes back in history, so the post comes back at the same scroll position. It stays
 * a real link, so Cmd/Ctrl/middle-click still open it in a new tab.
 */
export function BackLink({ fallback }: { fallback: { href: string; label: string } }) {
  const [back, setBack] = useState<string | null>(null);

  useEffect(() => {
    setBack(sameSiteReferrer(document.referrer, location.href));
  }, []);

  return (
    <a
      className="post__back"
      href={back ?? fallback.href}
      onClick={(e) => {
        if (!back || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        history.back();
      }}
    >
      <span aria-hidden="true">←</span> {back ? "Back" : fallback.label}
    </a>
  );
}
