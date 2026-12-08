import { useEffect, useState } from "react";
import { MoonIcon, SunIcon } from "./icons";
import { Tooltip } from "./Tooltip";

type Theme = "light" | "dark";

/** Flips <html data-theme>; the icon swap is pure CSS, so the server HTML never mismatches. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    const root = document.documentElement;
    // swap every colour in the same frame: without this, each element runs its own colour
    // transition and the page settles unevenly over ~200ms
    root.classList.add("theme-switching");
    root.dataset.theme = next;
    void root.offsetWidth;
    // lift the override only after the new colours have painted
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
    try {
      localStorage.setItem("theme", next);
    } catch {
      /* private mode: the choice lasts for this visit */
    }
    setTheme(next);
  };

  return (
    <Tooltip label={theme === "dark" ? "Switch to light" : "Switch to dark"} className="theme-tip" align="end">
      {/* the name says what pressing does and contains the tooltip text, so voice control can use either */}
      <button
        className="theme-toggle"
        type="button"
        aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        onClick={toggle}
      >
        <SunIcon />
        <MoonIcon />
      </button>
    </Tooltip>
  );
}
