import { ThinkingOrb } from "thinking-orbs";
import { Bar, Check, Field, Stage, States, Text, type Act } from "./kit";
import { Frame } from "./Frame";
import { QuestionMarkCircleIcon } from "@pikaicons/core-free";
import { ACCENT, COMPACT, TOKENS, WIDE, useSiteTheme } from "./look";
import { ToolIcon } from "./ToolIcon";
import "./InlineValidationDemo.css";

// Inline validation, after the form-error gold. A username is checked where it is typed, while the
// person is still on the field, not after they press the button. Beats: "sam" is typed; a small orb
// in the field says it is being checked; the ring and the line under the field say it is taken;
// typing again clears the error at once; ".lee" is checked and comes back free; Continue wakes up
// and is pressed, and settles on done. Plays once; the still is the payoff.
//
// What makes it read:
// - The message has its own lane under the field from the first frame: hint, error and success
//   swap in it (States), so nothing below moves when the error arrives.
// - The field's end slot holds one mark at a time: the orb while checking, the check when free.
//   One place, crossfaded, never two marks side by side.
// - The error leaves the moment the person edits, before the next check: validation that keeps
//   scolding while you fix it is the thing this rule is against.
// - Continue stays quiet until the name is free; the answer came before the press.
//
// Real strings: the title, the label, what is typed, the three messages, the button.
// The orb is Libraries.dev's thinking-orbs (searching), at its inline size.

type Status = "idle" | "checking" | "taken" | "free";
type S = { name: string; check: Status; sending: boolean; done: boolean; out: boolean };

const initial: S = { name: "", check: "idle", sending: false, done: false, out: false };
/** Where the cursor rests between loops. */
const REST = { wide: { x: 540, y: 250 }, compact: { x: 310, y: 270 } };
const poster: S = { name: "sam.lee", check: "free", sending: true, done: true, out: false };

async function script(a: Act<S>) {
  await a.wait(700);
  a.mark("type");
  await a.type("name", "sam", { interval: 110 });
  await a.wait(350);
  a.mark("check");
  a.put({ check: "checking" });
  await a.wait(1100);
  a.mark("taken");
  a.put({ check: "taken" });
  await a.wait(1600);
  // Only the ending is typed (a.type would clear the field): the error clears on the first key
  a.mark("fix");
  a.put({ name: "sam.", check: "idle" });
  for (const next of ["sam.l", "sam.le", "sam.lee"]) {
    await a.wait(120);
    a.put({ name: next });
  }
  await a.wait(350);
  a.put({ check: "checking" });
  await a.wait(1100);
  a.mark("free");
  a.put({ check: "free" });
  await a.wait(900);
  a.mark("send");
  await a.click({ at: "continue", x: 0.5, y: 0.5 });
  a.put({ sending: true });
  await a.wait(900);
  a.put({ done: true });
  await a.move({ at: "continue", x: 0.78, y: 1.9 });
  await a.wait(2400);
  // A new sign-up: the form fades, clears out of sight and comes back empty
  a.mark("reset");
  a.put({ out: true });
  await a.move(REST, { duration: 400 });
  await a.snap({ ...initial, out: true });
  a.put({ out: false });
  await a.wait(500);
}

const LANE: Record<Status, "hint" | "checking" | "taken" | "free"> = { idle: "hint", checking: "checking", taken: "taken", free: "free" };

export default function InlineValidationDemo() {
  const theme = useSiteTheme();
  return (
    <Stage<S>
      {...WIDE}
      height={304}
      compact={{ ...COMPACT, height: 304 }}
      initial={initial}
      poster={poster}
      script={script}
      theme={theme}
      accent={ACCENT[theme === "dark" ? "dark" : "light"]}
      tokens={TOKENS}
      cursor={{ at: REST }}
      className="dm-iv"
    >
      {(s, _rect, layout) => (
        <Frame layout={layout} title="Sign up" toolbar={<ToolIcon icon={QuestionMarkCircleIcon} />} className={`dm-iv__win${s.out ? " dm-out" : ""}`}>
          <div className="dm-iv__card">
            <Text className="dm-iv__title">Pick a username</Text>
            <div className="dm-iv__group">
              <Field
                label="Username"
                value={s.name}
                focused={!s.sending}
                status={s.check === "taken" ? "error" : undefined}
                trailing={
                  <span className="dm-iv__end">
                    <States
                      value={s.check === "checking" ? "checking" : s.check === "free" ? "free" : "none"}
                      states={{
                        none: <span className="dm-iv__mark" />,
                        checking: <ThinkingOrb state="searching" size={20} className="dm-iv__orb" />,
                        free: <Check on={s.check === "free"} size={16} />,
                      }}
                    />
                  </span>
                }
              />
              <div className="dm-iv__lane">
                <States
                  value={LANE[s.check]}
                  align="start"
                  states={{
                    hint: <Text className="dm-iv__msg">Letters, numbers and dots</Text>,
                    checking: <Text className="dm-iv__msg">{`Checking ${s.name}…`}</Text>,
                    taken: <Text className="dm-iv__msg dm-iv__msg--error">sam is taken. Try adding a surname</Text>,
                    free: <Text className="dm-iv__msg dm-iv__msg--ok">sam.lee is free</Text>,
                  }}
                />
              </div>
            </div>
            <span
              className="dm-iv__button"
              data-target="continue"
              data-cursor="pointer"
              data-ready={s.check === "free" || undefined}
              data-done={s.done || undefined}
            >
              <span className="dm-iv__layer" data-on={!s.sending || undefined}>
                Continue
              </span>
              <span className="dm-iv__layer" data-on={s.sending || undefined}>
                <Check on={s.done} pending={s.sending && !s.done} size={14} />
                <span className="dm-iv__labels">
                  <span className="dm-iv__label" data-on={!s.done || undefined}>
                    Saving
                  </span>
                  <span className="dm-iv__label" data-on={s.done || undefined}>
                    Username saved
                  </span>
                </span>
              </span>
            </span>
            <div className="dm-iv__foot">
              <Bar w={92} h={7} r={3.5} tone={2} />
              <Bar w={44} h={7} r={3.5} tone={3} />
            </div>
          </div>
        </Frame>
      )}
    </Stage>
  );
}
