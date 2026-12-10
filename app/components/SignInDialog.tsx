import { useEffect, useRef, type RefObject } from "react";
import type { Step } from "~/lib/signInFlow";
import { CloseIcon } from "./icons";
import { SignInFlow } from "./SignInFlow";

/**
 * The sign-in window the comment box opens on Post. A native <dialog> driven by `open`:
 * showModal() traps focus and makes the page inert; Esc and the close button call onClose, and
 * focus goes back to where it came from (`returnFocusRef`, else whatever was focused on open).
 *
 * The flow is mounted only while open, so each opening starts fresh at nextStep(session) (or
 * `startAt`): closing at the profile step and pressing Post again lands back on the profile.
 * Nothing typed in the comment box lives here, so closing never loses the draft.
 */
export function SignInDialog({
  open,
  onClose,
  onSignedIn,
  startAt,
  returnFocusRef,
}: {
  open: boolean;
  onClose(): void;
  onSignedIn(): void | Promise<void>;
  startAt?: Step;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);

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
      {open && <SignInFlow mode="dialog" onDone={onSignedIn} startAt={startAt} />}
    </dialog>
  );
}
