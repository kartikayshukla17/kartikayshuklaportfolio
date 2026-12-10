import { test } from "node:test";
import assert from "node:assert/strict";
import { schema } from "@dicebear/pixel-art";
import { isOptional, optionValues, renderAvatar, stepOption, toStyleOptions } from "./avatarStyle.ts";

const props = schema.properties as Record<string, { default?: unknown }>;

test("optionValues come from the installed style's schema defaults", () => {
  assert.deepEqual(optionValues("hair"), props.hair.default);
  assert.deepEqual(optionValues("clothingColor"), props.clothingColor.default);
  assert.ok(optionValues("clothingColor").every((v) => /^[0-9a-f]{6}$/.test(v)));
});

test("only keys the schema gates with a *Probability are optional", () => {
  assert.equal(isOptional("glasses"), true);
  for (const key of ["hair", "eyes", "mouth", "clothingColor"] as const) assert.equal(isOptional(key), false);
});

test("toStyleOptions passes the seed and leaves absent keys to the style", () => {
  assert.deepEqual(toStyleOptions({ seed: "priya.stripe", options: {} }), { seed: "priya.stripe" });
});

test("glasses are tri-state: absent, none, or a chosen pair", () => {
  assert.deepEqual(toStyleOptions({ seed: "s", options: { glasses: [] } }), {
    seed: "s",
    glasses: [],
    glassesProbability: 0,
  });
  assert.deepEqual(toStyleOptions({ seed: "s", options: { glasses: ["dark01"] } }), {
    seed: "s",
    glasses: ["dark01"],
    glassesProbability: 100,
  });
});

test("toStyleOptions drops values the style doesn't know, and empty non-optional keys", () => {
  assert.deepEqual(toStyleOptions({ seed: "s", options: { hair: ["nope"], eyes: [], mouth: ["happy01", "x"] } }), {
    seed: "s",
    mouth: ["happy01"],
  });
  // A stored pair that no longer exists falls back to the style's default, not to "none".
  assert.deepEqual(toStyleOptions({ seed: "s", options: { glasses: ["gone"] } }), { seed: "s" });
});

test("renderAvatar returns a data URI and what it shows", () => {
  const { uri, shown } = renderAvatar({ seed: "s", options: { hair: ["short05"], clothingColor: ["ffc425"] } });
  assert.match(uri, /^data:image\/svg\+xml;utf8,/);
  assert.equal(shown.hair, "short05");
  assert.equal(shown.clothingColor, "ffc425");
  assert.equal(renderAvatar({ seed: "s", options: { glasses: [] } }).shown.glasses, null);
  assert.equal(renderAvatar({ seed: "s", options: { glasses: ["light03"] } }).shown.glasses, "light03");
});

test("fixing one feature leaves the others as the seed drew them", () => {
  const base = renderAvatar({ seed: "priya.stripe", options: {} }).shown;
  const changed = renderAvatar({ seed: "priya.stripe", options: { hair: ["long01"], glasses: ["dark02"] } }).shown;
  assert.equal(changed.eyes, base.eyes);
  assert.equal(changed.mouth, base.mouth);
  assert.equal(changed.clothingColor, base.clothingColor);
});

test("renderAvatar is deterministic per settings", () => {
  const s = { seed: "abc", options: { eyes: ["variant03"] } };
  assert.equal(renderAvatar(s).uri, renderAvatar(s).uri);
});

test("stepOption moves from the shown value, wrapping at both ends", () => {
  const hair = optionValues("hair");
  const s = { seed: "s", options: {} };
  assert.deepEqual(stepOption(s, "hair", hair[0], 1).options, { hair: [hair[1]] });
  assert.deepEqual(stepOption(s, "hair", hair[0], -1).options, { hair: [hair[hair.length - 1]] });
  assert.deepEqual(stepOption(s, "hair", hair[hair.length - 1], 1).options, { hair: [hair[0]] });
});

test("stepOption keeps the seed and the other options", () => {
  const eyes = optionValues("eyes");
  const next = stepOption({ seed: "x", options: { mouth: ["happy01"] } }, "eyes", eyes[2], 1);
  assert.deepEqual(next, { seed: "x", options: { mouth: ["happy01"], eyes: [eyes[3]] } });
});

test("stepOption cycles glasses through none", () => {
  const glasses = optionValues("glasses");
  const s = { seed: "s", options: {} };
  assert.deepEqual(stepOption(s, "glasses", null, 1).options, { glasses: [glasses[0]] });
  assert.deepEqual(stepOption(s, "glasses", glasses[0], -1).options, { glasses: [] });
  assert.deepEqual(stepOption(s, "glasses", null, -1).options, { glasses: [glasses[glasses.length - 1]] });
  assert.deepEqual(stepOption(s, "glasses", glasses[glasses.length - 1], 1).options, { glasses: [] });
});

test("stepOption starts at an end when the shown value isn't in the list", () => {
  const eyes = optionValues("eyes");
  const s = { seed: "s", options: {} };
  assert.deepEqual(stepOption(s, "eyes", "unknown", 1).options, { eyes: [eyes[0]] });
  assert.deepEqual(stepOption(s, "eyes", null, -1).options, { eyes: [eyes[eyes.length - 1]] });
});

test("every key renders and steps without throwing for a seed", () => {
  const s = { seed: "new.ab12cd34", options: {} };
  const { shown } = renderAvatar(s);
  for (const key of ["hair", "eyes", "mouth", "glasses", "clothingColor"] as const) {
    const next = stepOption(s, key, shown[key], 1);
    assert.notEqual(renderAvatar(next).shown[key], shown[key]);
  }
});
