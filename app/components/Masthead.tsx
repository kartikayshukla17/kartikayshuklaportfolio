import { navItems, site } from "~/data/site";
import { useActiveSection } from "~/hooks/useActiveSection";
import { ThemeToggle } from "./ThemeToggle";

const sectionIds = navItems.map((n) => n.id);

export function Masthead() {
  const active = useActiveSection(sectionIds);

  return (
    <header className="masthead">
      <div className="masthead__top">
        <a className="avatar" href="#top" aria-label={`${site.name}, back to top`}>
          <img src="/assets/kartikay-avatar.webp" width={96} height={96} alt="" />
        </a>
        <nav className="nav" aria-label="Sections">
          {navItems.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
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
