import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Step } from "~/lib/signInFlow";
import { CloseIcon } from "./icons";
import { SignInFlow, type CommentDraft } from "./SignInFlow";

/**
 * The sign-in window the comment box opens on Post. A native <dialog> driven by `open`:
 * showModal() traps focus and makes the page inert; Esc and the close button call onClose, and
 * focus goes back to where it came from (`returnFocusRef`, else whatever was focused on open).
 *
 * The flow mounts on open and gets a new key each time, so every opening starts fresh at
 * nextStep(session) (or `startAt`): closing at the profile step and pressing Post again lands back
 * on the profile. It stays mounted for the 150ms close fade, so the card doesn't empty out as it
 * goes. The comment itself stays in the comment box's state (edited here through `comment`), so
 * closing never loses the draft.
 */
export function SignInDialog({
  open,
  onClose,
  onSignedIn,
  startAt,
  comment,
  returnFocusRef,
}: {
  open: boolean;
  onClose(): void;
  onSignedIn(): void | Promise<void>;
  startAt?: Step;
  /** The comment being posted, editable again at the profile step. */
  comment?: CommentDraft;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  // Derived during render, so no commit ever has the flow missing: a new key on every opening
  // (the fresh flow is there for showModal), and `closing` from the moment `open` goes false.
  const [openings, setOpenings] = useState(open ? 1 : 0);
  const [wasOpen, setWasOpen] = useState(open);
  const [closing, setClosing] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    setClosing(!open);
    if (open) setOpenings((n) => n + 1);
  }
  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(() => setClosing(false), CLOSE_MS);
    return () => clearTimeout(t);
  }, [closing]);

  const height = useMeasuredHeight(open || closing);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function restoreFocus() {
    const target = returnFocusRef?.current ?? opener.current;
    if (target?.isConnected) target.focus();
    opener.current = null;
  }

  return (
    <dialog
      ref={ref}
      className="signin"
      aria-labelledby="signin-title"
      onCancel={(e) => {
        // Esc: let React state close it, so `open` stays the one source of truth.
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        // Fires for every close, including a browser that closes on Esc despite preventDefault.
        restoreFocus();
        if (open) onClose();
      }}
    >
      <div className="signin__head">
        <h2 id="signin-title" className="signin__title">
          Sign in to post your comment
        </h2>
        <button type="button" className="signin__close" aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="signin__sizer" style={height.style}>
        <div className="signin__measure" ref={height.ref}>
          {(open || closing) && <SignInFlow key={openings} mode="dialog" onDone={onSignedIn} startAt={startAt} comment={comment} />}
        </div>
      </div>
    </dialog>
  );
}

const CLOSE_MS = 150;

/**
 * Animates the dialog's height between steps: measures the inner wrapper and hands the number to the
 * outer one, whose CSS transitions it. Back to auto once the dialog has closed, so each opening
 * starts at its natural size (auto → px never transitions) instead of the last step's height.
 * Reduced motion zeroes the transition and it just snaps.
 */
function useMeasuredHeight(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState<number | null>(null);
  if (!active && h !== null) setH(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const next = entry.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight;
      // Empty once the flow unmounts: nothing to size.
      if (next > 0) setH(next);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, style: h === null ? undefined : { height: h } };
}
