import { createAvatar } from "@dicebear/core";
import * as pixelArt from "@dicebear/pixel-art";
import { AVATAR_OPTION_KEYS, type AvatarSettings } from "./avatar.ts";

export type AvatarOptionKey = (typeof AVATAR_OPTION_KEYS)[number];

const props = (pixelArt.schema.properties ?? {}) as Record<string, { default?: unknown }>;

/** The values a feature can take, straight from the installed style (colours are hex without #). */
export function optionValues(key: AvatarOptionKey): string[] {
  const values = props[key]?.default;
  return Array.isArray(values) ? values.filter((v): v is string => typeof v === "string") : [];
}

/** Features the style can leave off (it has a `${key}Probability`), so "none" is a choice too. */
export function isOptional(key: AvatarOptionKey): boolean {
  return `${key}Probability` in props;
}

/**
 * Settings → createAvatar options. An absent key is left to the seed. For an optional feature,
 * `[]` means none and `[value]` means always that one, so the probability is derived here and never
 * stored. Values the style doesn't know are dropped (falling back to the seed's pick).
 */
export function toStyleOptions(s: AvatarSettings): Record<string, unknown> {
  const out: Record<string, unknown> = { seed: s.seed };
  for (const key of AVATAR_OPTION_KEYS) {
    const stored = s.options[key];
    if (!stored) continue;
    const optional = isOptional(key);
    if (stored.length === 0) {
      if (optional) {
        out[key] = [];
        out[`${key}Probability`] = 0;
      }
      continue;
    }
    const known = stored.filter((v) => optionValues(key).includes(v));
    if (known.length === 0) continue;
    out[key] = known;
    if (optional) out[`${key}Probability`] = 100;
  }
  return out;
}

export type ShownFeatures = Record<AvatarOptionKey, string | null>;

/** The SVG as a data URI, and which value of each feature it shows (null: left off). */
export function renderAvatar(s: AvatarSettings): { uri: string; shown: ShownFeatures } {
  const avatar = createAvatar(pixelArt, toStyleOptions(s));
  const extra = avatar.toJson().extra as Record<string, unknown>;
  const shown = {} as ShownFeatures;
  for (const key of AVATAR_OPTION_KEYS) {
    const value = extra[key];
    shown[key] = typeof value === "string" && value !== "transparent" ? value.replace(/^#/, "") : null;
  }
  return { uri: avatar.toDataUri(), shown };
}

/**
 * The next (dir 1) or previous (dir -1) value of one feature, counted from the one on screen, so
 * the first press moves one step from what the seed drew. Optional features include "none".
 */
export function stepOption(
  s: AvatarSettings,
  key: AvatarOptionKey,
  shown: string | null,
  dir: 1 | -1,
): AvatarSettings {
  const cycle: (string | null)[] = isOptional(key) ? [null, ...optionValues(key)] : optionValues(key);
  const at = cycle.indexOf(shown);
  const next = at === -1 ? (dir === 1 ? 0 : cycle.length - 1) : (at + dir + cycle.length) % cycle.length;
  const value = cycle[next];
  return { seed: s.seed, options: { ...s.options, [key]: value === null ? [] : [value] } };
}
