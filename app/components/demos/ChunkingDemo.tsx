import type { CSSProperties, ReactNode } from "react";
import { Bar, Icon, Stage, Text, Toggle, type Act } from "./kit";
import { Frame } from "./Frame";
import { SearchIcon } from "@pikaicons/core-free";
import { ACCENT, TOKENS, useSiteTheme } from "./look";
import { ToolIcon } from "./ToolIcon";
import "./ChunkingDemo.css";

// Chunking. The same nine settings, first as one undivided list, then settled into three titled
// groups. Nothing is added or removed: the rows only move, the gaps open and the group titles and
// panels arrive, which is the whole point of the rule. No cursor: this is a structure changing,
// not a person doing something. Plays once; the still is the grouped list.
//
// What makes it read:
// - Every row keeps its identity and its trailing control while it travels; only position changes,
//   on one curve, the groups a beat apart in reading order.
// - The flat list is honestly hard to scan (equal pitch, a hairline under everything), so the
//   difference is the structure, not a restyle.
// - The last group runs off the bottom edge: a settings page scrolls, and the payoff (three
//   named groups) is whole above it.
//
// Real strings: the window title, the nine labels and the three group names. Values are bars.

type S = { grouped: boolean };

const ROW = 28;
const HEAD = 24; // a group title's height above its panel
const GAP = 12; // between one panel and the next group's title

type Setting = { label: string; end: ReactNode };
const GROUPS: { title: string; rows: Setting[] }[] = [
  {
    title: "Account",
    rows: [
      { label: "Name", end: <Bar w={64} h={7} r={3.5} tone={3} /> },
      { label: "Email", end: <Bar w={88} h={7} r={3.5} tone={3} /> },
      { label: "Password", end: <Icon name="chevron-right" size={14} className="dm-ch__chev" /> },
    ],
  },
  {
    title: "Notifications",
    rows: [
      { label: "Push notifications", end: <Toggle on /> },
      { label: "Weekly email digest", end: <Toggle on={false} /> },
      { label: "Sounds", end: <Toggle on /> },
    ],
  },
  {
    title: "Privacy",
    rows: [
      { label: "Who can see your profile", end: <Bar w={52} h={7} r={3.5} tone={3} /> },
      { label: "Read receipts", end: <Toggle on /> },
      { label: "Blocked accounts", end: <Icon name="chevron-right" size={14} className="dm-ch__chev" /> },
    ],
  },
];

/** Where each group sits from the top of the list. Flat, the groups touch and each panel slides
 * up under its (hidden) title, so the rows read as one list; grouped, titles and gaps open. */
function groupTops(grouped: boolean) {
  let y = 0;
  return GROUPS.map((g) => {
    const top = y;
    y += (grouped ? HEAD + GAP : 0) + g.rows.length * ROW;
    return top;
  });
}

const initial: S = { grouped: false };
const poster: S = { grouped: true };

async function script(a: Act<S>) {
  // Long enough on the flat list to try reading it
  await a.wait(1800);
  a.mark("group");
  a.put({ grouped: true });
  await a.wait(3200);
  // Back to the one long list, so the next loop shows the difference again
  a.mark("ungroup");
  a.put({ grouped: false });
  await a.wait(1000);
}

export default function ChunkingDemo() {
  const theme = useSiteTheme();
  return (
    <Stage<S>
      width={640}
      height={424}
      compact={{ below: 560, width: 358, height: 424 }}
      initial={initial}
      poster={poster}
      script={script}
      theme={theme}
      accent={ACCENT[theme === "dark" ? "dark" : "light"]}
      tokens={TOKENS}
      className="dm-ch"
    >
      {(s, _rect, layout) => {
        const tops = groupTops(s.grouped);
        return (
          <Frame layout={layout} title="Settings" toolbar={<ToolIcon icon={SearchIcon} />} className="dm-ch__win">
            <div className="dm-ch__body" data-grouped={s.grouped || undefined}>
              {GROUPS.map((g, gi) => (
                <div
                  key={g.title}
                  className="dm-ch__group"
                  data-first={gi === 0 || undefined}
                  style={{ "--d": `${gi * 70}ms`, transform: `translateY(${tops[gi]}px)` } as CSSProperties}
                >
                  <Text className="dm-ch__title">{g.title}</Text>
                  <div className="dm-ch__panel" style={{ transform: `translateY(${s.grouped ? 0 : -HEAD}px)` }}>
                    {g.rows.map((r) => (
                      <div key={r.label} className="dm-ch__row">
                        <Text className="dm-ch__label">{r.label}</Text>
                        <span className="dm-ch__end">{r.end}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Frame>
        );
      }}
    </Stage>
  );
}
