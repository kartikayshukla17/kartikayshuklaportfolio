import { lazy, Suspense, useEffect, useState, type ComponentType, type LazyExoticComponent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { isDemoName, type DemoName } from "~/lib/demos";
import "./demos.css";

/**
 * Each demo is its own chunk, loaded only when a post has a slot for it, so a post without demos
 * pays nothing and one with demos pays only for the ones it uses.
 */
const DEMOS: Record<DemoName, LazyExoticComponent<ComponentType>> = {
  chunking: lazy(() => import("./ChunkingDemo")),
  "inline-validation": lazy(() => import("./InlineValidationDemo")),
  "progressive-disclosure": lazy(() => import("./ProgressiveDisclosureDemo")),
  "recognition-over-recall": lazy(() => import("./RecognitionDemo")),
  "change-blindness": lazy(() => import("./ChangeBlindnessDemo")),
};

/** What each demo shows, for screen readers: the stage itself is a picture, not controls. */
const LABELS: Record<DemoName, string> = {
  chunking:
    "A settings screen. Nine options start as one long list, then the same nine settle into three titled groups: Account, Notifications and Privacy.",
  "inline-validation":
    "A sign-up form. A username is typed, checked while you wait, and marked as taken right under the field; a suffix is added, the field turns valid, and the account is created.",
  "progressive-disclosure":
    "An export dialog showing only the format and the Export button. Clicking More options opens three advanced settings, and the button moves down with them.",
  "recognition-over-recall":
    "A document with the command menu opened by Command K. It lists recent commands with their shortcuts; typing exp narrows it to the two export commands.",
  "change-blindness":
    "A checkout. A promo code is applied at the bottom of the form; across the screen a discount line opens, the total rolls down, and a glow runs around the total once so the change is noticed.",
};

/**
 * A demo loops while its whole card is on screen. Scrolled partly away it stops on its first frame,
 * and it starts the story from the top once whole again (kit/stage.tsx); a background tab stops it
 * too. Under reduced motion the kit shows its result frame and runs nothing.
 */
function DemoFigure({ name }: { name: DemoName }) {
  const Demo = DEMOS[name];
  return (
    <div className="demo">
      <div className="demo__stage" role="img" aria-label={LABELS[name]}>
        <Suspense fallback={<div className="demo__placeholder" />}>
          <Demo />
        </Suspense>
      </div>
    </div>
  );
}

type Slot = { el: HTMLElement; name: DemoName };

/**
 * Fills the post body's `<div data-demo>` slots (markdown.ts) with their demos. The body is
 * server HTML set with dangerouslySetInnerHTML, so the demos are portals into it, collected again
 * whenever the HTML changes (the editor's preview re-renders as you type).
 */
export function PostDemos({ bodyRef, html }: { bodyRef: RefObject<HTMLElement | null>; html: string }) {
  const [slots, setSlots] = useState<Slot[]>([]);
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const found: Slot[] = [];
    for (const el of body.querySelectorAll<HTMLElement>("[data-demo]")) {
      const name = el.dataset.demo ?? "";
      if (isDemoName(name)) found.push({ el, name });
    }
    setSlots(found);
  }, [bodyRef, html]);
  return slots.map(({ el, name }, i) => createPortal(<DemoFigure name={name} />, el, `${i}-${name}`));
}
