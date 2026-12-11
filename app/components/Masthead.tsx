import { navItems, site } from "~/data/site";
import { useActiveSection } from "~/hooks/useActiveSection";
import { ThemeToggle } from "./ThemeToggle";

const sectionIds = navItems.map((n) => n.id);

/**
 * On the home page, nav links jump to sections on the same page and the active one tracks
 * scroll position. Everywhere else, they're links back to those sections on `/`, the avatar
 * goes to `/` instead of `#top`, and nothing is ever "active" (`useActiveSection` finds no
 * section elements to observe here, so it's a no-op rather than a hook called conditionally).
 */
export function Masthead({ home = true }: { home?: boolean }) {
  const active = useActiveSection(home ? sectionIds : []);

  return (
    <header className="masthead">
      <div className="masthead__top">
        <a className="avatar" href={home ? "#top" : "/"} aria-label={home ? `${site.name}, back to top` : `${site.name}, home`}>
          <img src="/assets/kartikay-avatar.webp" width={96} height={96} alt="" />
        </a>
        <nav className="nav" aria-label="Sections">
          {navItems.map((item) => (
            <a
              key={item.id}
              href={home ? `#${item.id}` : `/#${item.id}`}
              aria-current={active === item.id ? "location" : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
}
