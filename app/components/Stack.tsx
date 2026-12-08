import { useMemo, useRef, useState, type PointerEvent } from "react";
import { stack } from "~/data/profile";
import { projects } from "~/data/projects";

/*
 * Hover a tool: it lifts, the tools it shipped with stay lit, the rest fade back in a ripple
 * that starts at the pointer, and the note names the projects that use it.
 * Pointer only. On touch and keyboard the stack is a plain list, and the projects say the same thing.
 */

const ITEMS = stack.flatMap((g) => g.items);
const STACK_NAMES = new Set(ITEMS.map((i) => i.name));
/** Tools in every project: lit beside whatever else is hovered. */
const EVERYWHERE = new Set(ITEMS.filter((i) => i.usage === "everywhere").map((i) => i.name));
const ALIAS: Record<string, string> = { Postgres: "PostgreSQL", "React Router": "React" };

/** Each project's tech, normalised to the stack's names ("Next.js 15" → "Next.js"). */
const projectTags = projects.map((p) => {
  const tags = new Set(
    p.tech.map((t) => {
      const base = t.replace(/\s+\d+(\.\d+)*$/, "");
      return ALIAS[base] ?? base;
    }),
  );
  if (tags.has("Next.js")) tags.add("React"); // Next.js is React
  return { title: p.title, tags };
});

type Usage =
  | { kind: "projects"; titles: string[]; related: Set<string> }
  | { kind: "everywhere" }
  | { kind: "some" };

function usage(name: string): Usage {
  const declared = ITEMS.find((i) => i.name === name)?.usage;
  if (declared === "everywhere") return { kind: "everywhere" };
  const used = projectTags.filter((p) => p.tags.has(name));
  if (used.length === 0) return { kind: "some" };
  const related = new Set(EVERYWHERE);
  for (const p of used) for (const t of p.tags) if (t !== name && STACK_NAMES.has(t)) related.add(t);
  return { kind: "projects", titles: used.map((p) => p.title), related };
}

// "A, B and C", the site's list style (no serial comma)
const listFormat = new Intl.ListFormat("en-GB", { style: "long", type: "conjunction" });

function note(u: Usage) {
  if (u.kind === "everywhere") return "used in every project";
  if (u.kind === "some") return "used in some projects";
  return `used in ${listFormat.format(u.titles)}`;
}

export function Stack() {
  const ref = useRef<HTMLDListElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const info = useMemo(() => (active ? usage(active) : null), [active]);

  function enter(e: PointerEvent<HTMLSpanElement>, name: string) {
    if (e.pointerType !== "mouse" || name === active) return;
    // The fade spreads out from the hovered chip: up to 90ms for the farthest one.
    const lead = e.currentTarget.getBoundingClientRect();
    const lx = lead.left + lead.width / 2, ly = lead.top + lead.height / 2;
    ref.current?.querySelectorAll<HTMLElement>(".chip").forEach((chip) => {
      const r = chip.getBoundingClientRect();
      const dist = Math.hypot(r.left + r.width / 2 - lx, r.top + r.height / 2 - ly);
      chip.style.setProperty("--d", `${Math.min(90, Math.round(dist * 0.18))}ms`);
    });
    setActive(name);
  }

  const stateOf = (name: string) => {
    if (!active || !info) return undefined;
    if (name === active) return "lead";
    // "everywhere" pairs with everything and "some" names no projects: only the lead lifts.
    if (info.kind !== "projects") return undefined;
    return info.related.has(name) ? "related" : "dim";
  };

  return (
    <section id="stack" className="block" aria-labelledby="stack-h">
      <h2 id="stack-h" className="label">
        Stack
      </h2>
      <dl
        className="stack"
        ref={ref}
        data-active={active ? "" : undefined}
        // Leaving the whole list resets; gaps between chips keep the current one lit.
        onPointerLeave={() => setActive(null)}
      >
        {stack.map(({ group, items }) => (
          <div className="stack__group" key={group}>
            <dt>{group}</dt>
            <dd>
              {items.map((item) => (
                <span
                  className="chip"
                  key={item.name}
                  data-s={stateOf(item.name)}
                  onPointerEnter={(e) => enter(e, item.name)}
                >
                  <img
                    src={`/assets/icons/${item.icon}.svg`}
                    alt=""
                    width={16}
                    height={16}
                    className={item.mono ? "mono-icon" : undefined}
                  />
                  {item.name}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      {/* Hover-only aid; the projects list carries the same facts for everyone else. */}
      <p className="stack__note" aria-hidden="true">
        {active && info ? (
          <>
            <span className="stack__note-name">{active}</span> · {note(info)}
          </>
        ) : (
          "Hover a tool to see where it’s used."
        )}
      </p>
    </section>
  );
}
