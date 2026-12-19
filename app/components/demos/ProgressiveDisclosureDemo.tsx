import { Bar, Button, Collapse, Icon, Roll, Segmented, Stage, Text, Toggle, type Act } from "./kit";
import { Frame } from "./Frame";
import { Share01Icon } from "@pikaicons/core-free";
import { ACCENT, TOKENS, useSiteTheme } from "./look";
import { ToolIcon } from "./ToolIcon";
import "./ProgressiveDisclosureDemo.css";

// Progressive disclosure. An export dialog shows the one choice most people make (the format) and
// the action; the settings a few people need wait behind "More options". Beats: the dialog rests
// with the common case ready to go; the cursor opens More options; three advanced settings open
// in place and carry the footer down with them; the chevron turns and the label says what a second
// click would do. Plays once; the still is the dialog open.
//
// What makes it read:
// - The closed dialog is complete: Export works from the first frame, so the hidden settings are
//   an extra, not a missing step.
// - The settings open in place (Collapse), the footer moving with their height, never a jump or a
//   blank band before the rows arrive.
// - The disclosure is one control that changes on itself: the chevron turns, "More" rolls to "Fewer".
//
// Real strings: the title, Format and its three choices, the disclosure, the three settings and
// their values, the two buttons.

type S = { open: boolean };

const initial: S = { open: false };
/** Where the cursor rests between loops, clear of the dialog. */
const REST = { wide: { x: 560, y: 340 }, compact: { x: 320, y: 330 } };
const poster: S = { open: true };

async function script(a: Act<S>) {
  await a.wait(1400);
  a.mark("open");
  await a.click({ at: "more", x: 0.86, y: 0.55 });
  a.put({ open: true });
  // Off the label, so the change on it is readable
  await a.move({ at: "more", x: 1.25, y: 1.6 });
  await a.wait(3000);
  // Closed by the same control, and the cursor back where it rests, so the loop starts as it began
  a.mark("close");
  await a.click({ at: "more", x: 0.86, y: 0.55 });
  a.put({ open: false });
  await a.move(REST);
}

const ADVANCED: { label: string; value: string | null }[] = [
  { label: "Pages", value: "All" },
  { label: "Resolution", value: "2x" },
  { label: "Include comments", value: null },
];

export default function ProgressiveDisclosureDemo() {
  const theme = useSiteTheme();
  return (
    <Stage<S>
      width={640}
      height={380}
      compact={{ below: 560, width: 358, height: 358 }}
      initial={initial}
      poster={poster}
      script={script}
      theme={theme}
      accent={ACCENT[theme === "dark" ? "dark" : "light"]}
      tokens={TOKENS}
      cursor={{ at: REST }}
      className="dm-pd"
    >
      {(s, _rect, layout) => (
        <>
          {/* The document being exported: context, all filler, off the bottom */}
          <Frame layout={layout} title="Quarterly report" toolbar={<ToolIcon icon={Share01Icon} />} className="dm-pd__doc">
            <div className="dm-pd__page">
              <Bar w={180} h={10} r={5} tone={4} />
              {[92, 84, 96, 70].map((w, i) => (
                <Bar key={i} w={`${w}%`} h={7} r={3.5} tone={2} />
              ))}
              <Bar w={120} h={9} r={4.5} tone={3} className="dm-pd__subhead" />
              {[88, 94, 62].map((w, i) => (
                <Bar key={i} w={`${w}%`} h={7} r={3.5} tone={2} />
              ))}
            </div>
          </Frame>
          <div className="dm-pd__dialog">
            <Text className="dm-pd__title">Export</Text>
            <div className="dm-pd__group">
              <Text className="dm-pd__label">Format</Text>
              <Segmented items={["PDF", "PNG", "SVG"]} value={0} className="dm-pd__seg" />
            </div>

            <span className="dm-pd__more" data-target="more" data-cursor="pointer" data-open={s.open || undefined}>
              <span className="dm-pd__more-label">
                <Roll variant="fade">{s.open ? "Fewer" : "More"}</Roll> options
              </span>
              <Icon name="chevron-down" size={14} className="dm-pd__chev" />
            </span>

            <Collapse open={s.open}>
              <div className="dm-pd__advanced">
                {ADVANCED.map((row) => (
                  <div key={row.label} className="dm-pd__row">
                    <Text className="dm-pd__row-label">{row.label}</Text>
                    {row.value ? (
                      <span className="dm-pd__select">
                        <Text>{row.value}</Text>
                        <Icon name="chevron-down" size={12} className="dm-pd__select-chev" />
                      </span>
                    ) : (
                      <Toggle on={false} />
                    )}
                  </div>
                ))}
              </div>
            </Collapse>

            <div className="dm-pd__foot">
              <Button size="large">Cancel</Button>
              <Button size="large" variant="primary">
                Export
              </Button>
            </div>
          </div>
        </>
      )}
    </Stage>
  );
}
