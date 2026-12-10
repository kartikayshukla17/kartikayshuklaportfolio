export const AVATAR_OPTION_KEYS = ["hair", "eyes", "mouth", "glasses", "clothingColor"] as const;

export type AvatarSettings = { seed: string; options: Record<string, string[]> };

const MAX_BYTES = 1024;
const byteLength = (s: string) => new TextEncoder().encode(s).length;
const isKnownKey = (k: string) => (AVATAR_OPTION_KEYS as readonly string[]).includes(k);
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/** Null, malformed or oversized input means "seed = handle, no options". Unknown keys are dropped. */
export function parseAvatarSettings(raw: string | null | undefined, handle: string): AvatarSettings {
  const fallback: AvatarSettings = { seed: handle, options: {} };
  if (!raw || byteLength(raw) > MAX_BYTES) return fallback;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fallback;
  const { seed, options } = parsed as { seed?: unknown; options?: unknown };
  if (typeof seed !== "string" || !seed) return fallback;
  const clean: Record<string, string[]> = {};
  if (options && typeof options === "object" && !Array.isArray(options)) {
    for (const [key, value] of Object.entries(options)) {
      if (isKnownKey(key) && isStringArray(value)) clean[key] = value;
    }
  }
  return { seed, options: clean };
}

export function serializeAvatarSettings(s: AvatarSettings): string {
  for (const [key, value] of Object.entries(s.options)) {
    if (!isKnownKey(key)) throw new Error(`Unknown avatar option: ${key}`);
    if (!isStringArray(value)) throw new Error(`Avatar option ${key} must be an array of strings`);
  }
  const json = JSON.stringify({ seed: s.seed, options: s.options });
  if (byteLength(json) > MAX_BYTES) throw new Error("Avatar settings are over 1 KB");
  return json;
}
