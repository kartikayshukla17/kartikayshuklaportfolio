import { PikaIcon } from "@pikaicons/react";
import { CopyIcon, DownloadDownIcon, FolderIcon, LinkSlantIcon, PhotoImageIcon } from "@pikaicons/core-free";
import { Bar, Collapse, Field, Popover, Stage, Text, type Act } from "./kit";
import { Frame } from "./Frame";
import { Share01Icon } from "@pikaicons/core-free";
import { ACCENT, COMPACT, TOKENS, WIDE, useSiteTheme } from "./look";
import { ToolIcon } from "./ToolIcon";
import "./RecognitionDemo.css";

// Recognition over recall, after the linear gold. Nobody has to remember what the export command is
// called or what its shortcut is: the command menu shows recent commands with their shortcuts, and
// typing a few letters narrows them to the ones that match. Beats: a document at rest; ⌘K (its
// keycaps shown) opens the menu on the recent list; "exp" is typed and the list closes up around
// the two export commands, the first highlighted with its shortcut beside it. Plays once; the
// still is the narrowed list.
//
// What makes it read:
// - The menu opens full: its recent commands are there on the first frame, each with an icon and
//   a shortcut, so the viewer sees choices, not an empty box waiting for a name.
// - Rows that stop matching close up (Collapse) and the ones below ride up; the menu stays pinned
//   by its top edge.
// - The highlight stays on the first match the whole time, the way a real palette behaves.
//
// Real strings: what is typed and the five commands with their shortcuts. The document is filler.
// Icons are Pikaicons, at one size and stroke.

type S = { open: boolean; query: string };

const COMMANDS = [
  { label: "Export as PDF", keys: "⇧⌘E", icon: DownloadDownIcon },
  { label: "Copy link", keys: "⌘L", icon: LinkSlantIcon },
  { label: "Duplicate page", keys: "⌘D", icon: CopyIcon },
  { label: "Export as PNG", keys: "⇧⌘P", icon: PhotoImageIcon },
  { label: "Move to…", keys: "⌘M", icon: FolderIcon },
];

const matches = (label: string, query: string) => !query || label.toLowerCase().includes(query.toLowerCase());

const initial: S = { open: false, query: "" };
const poster: S = { open: true, query: "exp" };

async function script(a: Act<S>) {
  await a.wait(1000);
  a.mark("open");
  await a.key("cmd+k");
  a.put({ open: true });
  // Reading time on the full list: this is the recognition half of the story
  await a.wait(1600);
  a.mark("type");
  await a.type("query", "exp", { interval: 150 });
  await a.wait(3000);
  // Esc closes it; the query clears once the menu is gone, so the next ⌘K opens on the full list
  a.mark("close");
  await a.key("esc");
  a.put({ open: false });
  await a.wait(500);
  a.put({ query: "" });
  await a.wait(600);
}

export default function RecognitionDemo() {
  const theme = useSiteTheme();
  return (
    <Stage<S>
      {...WIDE}
      height={332}
      compact={{ ...COMPACT, height: 332 }}
      initial={initial}
      poster={poster}
      script={script}
      theme={theme}
      accent={ACCENT[theme === "dark" ? "dark" : "light"]}
      tokens={TOKENS}
      // Narrow, the menu spans the card, so the keycaps sit in the header between title and icon
      keys={{ wide: "bottom-right", compact: "top" }}
      className="dm-rc"
    >
      {(s, _rect, layout) => {
        const first = COMMANDS.findIndex((c) => matches(c.label, s.query));
        return (
          <>
            <Frame layout={layout} title="Launch plan" toolbar={<ToolIcon icon={Share01Icon} />} className="dm-rc__doc">
              <div className="dm-rc__page">
                <Bar w={200} h={10} r={5} tone={4} />
                {[94, 86, 90, 58].map((w, i) => (
                  <Bar key={i} w={`${w}%`} h={7} r={3.5} tone={2} />
                ))}
                <Bar w={132} h={9} r={4.5} tone={3} className="dm-rc__subhead" />
                {[90, 80, 66].map((w, i) => (
                  <Bar key={i} w={`${w}%`} h={7} r={3.5} tone={2} />
                ))}
              </div>
            </Frame>
            <Popover show={s.open} origin="top center" className="dm-rc__menu">
              <Field value={s.query} placeholder="Type a command" focused={s.open} className="dm-rc__field" />
              <div className="dm-rc__list">
                <Text className="dm-rc__section">Recent</Text>
                {COMMANDS.map((c, i) => (
                  <Collapse key={c.label} open={matches(c.label, s.query)}>
                    <div className="dm-rc__item" data-active={i === first || undefined}>
                      <PikaIcon icon={c.icon} size={16} strokeWidth={1.5 * 24 / 16} className="dm-rc__icon" aria-hidden />
                      <Text className="dm-rc__label">{c.label}</Text>
                      <span className="dm-rc__keys">{c.keys}</span>
                    </div>
                  </Collapse>
                ))}
              </div>
            </Popover>
          </>
        );
      }}
    </Stage>
  );
}
