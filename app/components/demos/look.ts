import { useEffect, useState } from "react";
import type { LookTokens, Theme } from "./kit";

/**
 * The site's theme, as <html data-theme> says it (ThemeToggle flips it), so a demo turns dark with
 * the page. Light until mounted: demos only mount on the client, after the boot script has set it.
 */
export function useSiteTheme(): Theme {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setTheme(root.dataset.theme === "dark" ? "dark" : "light");
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return theme;
}

/** The site's orange, per theme (app.css --accent). */
export const ACCENT: Record<"light" | "dark", string> = { light: "#eb5d31", dark: "#f0703f" };

/** The site's type and grays mapped onto the kit's tokens, so a demo reads as part of the page. */
export const TOKENS: LookTokens = {
  "--ss-font": "var(--sans)",
  "--ss-well": "var(--surface)",
};

/** Design sizes: 640 wide fills the post column 1:1; 358 is a phone's column. Most demos use these;
 * a demo that needs more height passes its own, and app.css reserves its slot to match. */
export const WIDE = { width: 640, height: 360 } as const;
export const COMPACT = { below: 560, width: 358, height: 380 } as const;
