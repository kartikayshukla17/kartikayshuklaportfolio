/**
 * The demos a post may embed, by name. A post asks for one with a fenced block:
 *
 *   ```demo
 *   chunking
 *   ```
 *
 * The renderer (markdown.ts) turns a known name into an empty `<div data-demo="…">` slot and leaves
 * anything else as an ordinary code block, so a typo shows up in the preview as code. The post page
 * mounts the React demo into the slot (components/demos/PostDemos.tsx). Names only here: no React,
 * so the renderer stays free of the demos' code on the server and in the editor.
 */
export const DEMO_NAMES = [
  "chunking",
  "inline-validation",
  "progressive-disclosure",
  "recognition-over-recall",
  "change-blindness",
] as const;

export type DemoName = (typeof DEMO_NAMES)[number];

export function isDemoName(value: string): value is DemoName {
  return (DEMO_NAMES as readonly string[]).includes(value);
}
