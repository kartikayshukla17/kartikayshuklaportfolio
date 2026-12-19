import { BorderBeam } from "border-beam";
import { Bar, Button, Collapse, Count, Field, Icon, Stage, Text, type Act } from "./kit";
import { Frame } from "./Frame";
import { LockCloseIcon } from "@pikaicons/core-free";
import { ACCENT, COMPACT, TOKENS, WIDE, useSiteTheme } from "./look";
import { ToolIcon } from "./ToolIcon";
import "./ChangeBlindnessDemo.css";

// Change blindness, after the table-edit gold. The person's eyes are where their hands are: on the
// promo code field at the bottom of the form. The thing that changes, the total, is across the
// window in the order summary, where nobody is looking. Beats: the code is typed; Apply is pressed
// and says Applied on itself; a beat later the Discount line opens in the summary, the total rolls
// down, and a beam runs round the total once to pull the eye across. Plays once; the still is
// the payoff, the new total held.
//
// What makes it read:
// - The cursor stays on Apply the whole time. The viewer's eye is held there too, which is the
//   situation the rule is about; the beam is what makes the far change findable.
// - The effect follows its cause a beat later (Collapse, then Count), never with the click.
// - The total rolls its digits instead of swapping, the Discount line carries the rows below it
//   as it opens, and the beam goes out by itself once it has been seen: one cue, said once.
//
// Real strings: the title, the plan, the code, the button, Discount, Total and the amounts.
// The beam is Libraries.dev's border-beam: sunset held in its orange range, drawn with its dark-ground
// palette on both themes, because the light one is too pale on a white card to pull the eye.

type S = { code: string; focused: boolean; applied: boolean; beam: boolean; out: boolean };

const PRICE = 96;
const OFF = 19.2;
const money = (n: number) => `$${n.toFixed(2)}`;

const initial: S = { code: "", focused: false, applied: false, beam: false, out: false };
/** Where the cursor rests between loops. */
const REST = { wide: { x: 300, y: 250 }, compact: { x: 300, y: 300 } };
const poster: S = { code: "SPRING20", focused: false, applied: true, beam: false, out: false };

async function script(a: Act<S>) {
  await a.wait(800);
  a.mark("focus");
  await a.click({ at: "code", x: 0.3, y: 0.5 });
  a.put({ focused: true });
  await a.wait(200);
  a.mark("type");
  await a.type("code", "SPRING20", { interval: 80 });
  await a.wait(400);
  a.mark("apply");
  await a.click({ at: "apply", x: 0.62, y: 0.6 });
  a.put({ focused: false, applied: true });
  await a.wait(350);
  a.mark("beam");
  a.put({ beam: true });
  await a.wait(2600);
  a.put({ beam: false });
  await a.wait(1800);
  // A new checkout: the order fades, resets out of sight and comes back at full price
  a.mark("reset");
  a.put({ out: true });
  await a.move(REST, { duration: 400 });
  await a.snap({ ...initial, out: true });
  a.put({ out: false });
  await a.wait(500);
}

function Summary({ applied, beam }: { applied: boolean; beam: boolean }) {
  return (
    <div className="dm-cb__summary">
      <Text className="dm-cb__heading">Order summary</Text>
      <div className="dm-cb__line">
        <Text className="dm-cb__item">Pro plan, yearly</Text>
        <span className="dm-cb__amt">{money(PRICE)}</span>
      </div>
      <Collapse open={applied}>
        <div className="dm-cb__line dm-cb__line--discount">
          <Text>Discount</Text>
          <span className="dm-cb__amt">−{money(OFF)}</span>
        </div>
      </Collapse>
      <BorderBeam size="md" colorVariant="sunset" theme="dark" active={beam} strength={1} brightness={1.6} saturation={1.6} hueRange={12} staticColors duration={1.5} className="dm-cb__beam">
        <div className="dm-cb__total" data-target="total">
          <Text className="dm-cb__total-label">Total</Text>
          <span className="dm-cb__total-amt">
            <Count value={applied ? PRICE - OFF : PRICE} format={money} duration={900} />
          </span>
        </div>
      </BorderBeam>
    </div>
  );
}

function Promo({ code, focused, applied }: Pick<S, "code" | "focused" | "applied">) {
  return (
    <div className="dm-cb__promo">
      <Field label="Promo code" value={code} focused={focused} box={{ "data-target": "code", "data-cursor": "ibeam" }} className="dm-cb__code" />
      <Button size="large" data-target="apply" className="dm-cb__apply" icon={applied ? <Icon name="check" size={14} stroke={1.8} /> : undefined}>
        {applied ? "Applied" : "Apply"}
      </Button>
    </div>
  );
}

export default function ChangeBlindnessDemo() {
  const theme = useSiteTheme();
  const dark = theme === "dark";
  return (
    <Stage<S>
      {...WIDE}
      height={290}
      compact={{ ...COMPACT, height: 332 }}
      initial={initial}
      poster={poster}
      script={script}
      theme={theme}
      accent={ACCENT[dark ? "dark" : "light"]}
      tokens={TOKENS}
      cursor={{ at: REST }}
      className="dm-cb"
    >
      {(s, _rect, layout) => (
        <Frame layout={layout} title="Checkout" toolbar={<ToolIcon icon={LockCloseIcon} />} className={`dm-cb__win${s.out ? " dm-out" : ""}`}>
          {layout === "wide" ? (
            <div className="dm-cb__body">
              <div className="dm-cb__form">
                <div className="dm-cb__field">
                  <Text className="dm-cb__label">Email</Text>
                  <div className="dm-cb__box">
                    <Bar w={148} h={7} r={3.5} tone={3} />
                  </div>
                </div>
                <div className="dm-cb__field">
                  <Text className="dm-cb__label">Card</Text>
                  <div className="dm-cb__box">
                    <Icon name="card" size={16} className="dm-cb__card-icon" />
                    <Bar w={118} h={7} r={3.5} tone={3} />
                  </div>
                </div>
                <Promo code={s.code} focused={s.focused} applied={s.applied} />
              </div>
              <Summary applied={s.applied} beam={s.beam} />
            </div>
          ) : (
            <div className="dm-cb__body dm-cb__body--stack">
              <Summary applied={s.applied} beam={s.beam} />
              <div className="dm-cb__form">
                <Promo code={s.code} focused={s.focused} applied={s.applied} />
              </div>
            </div>
          )}
        </Frame>
      )}
    </Stage>
  );
}
