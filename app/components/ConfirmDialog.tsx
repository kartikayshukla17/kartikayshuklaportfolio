import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { CloseIcon } from "./icons";
import { PrimaryButton } from "./PrimaryButton";

/**
 * An in-page "are you sure?" on a native <dialog>, in the sign-in window's frame. showModal() traps
 * focus and makes the page inert; focus starts on Cancel (the safe choice) and goes back to the
 * button that opened it. Esc, Cancel and the close button call onClose, except while `busy`, so a
 * request in flight can't be walked away from. The error line is for a refusal from the server.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  danger = false,
  busy = false,
  error,
  onConfirm,
  onClose,
  returnFocusRef,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onConfirm(): void;
  onClose(): void;
  /** The trigger. Safari doesn't focus a button on click, so activeElement alone can't be trusted to find it. */
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();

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

  const close = () => {
    if (!busy) onClose();
  };

  return (
    <dialog
      ref={ref}
      className="signin confirm"
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Esc: React state stays the one source of truth for `open`.
        e.preventDefault();
        close();
      }}
      onClose={() => {
        const target = returnFocusRef?.current ?? opener.current;
        opener.current = null;
        if (target?.isConnected) target.focus();
        if (open) onClose();
      }}
    >
      <div className="signin__head">
        <h2 id={titleId} className="signin__title">
          {title}
        </h2>
        <button type="button" className="signin__close" aria-label="Close" onClick={close}>
          <CloseIcon />
        </button>
      </div>
      <div className="confirm__body">{children}</div>
      {error && (
        <p className="auth__error" role="alert">
          {error}
        </p>
      )}
      <div className="confirm__actions">
        <button type="button" className="btn btn--secondary" data-autofocus onClick={close} disabled={busy}>
          Cancel
        </button>
        {danger ? (
          // Destructive: a quiet button whose label carries the warning, like the account page's delete.
          <button type="button" className="btn btn--secondary danger-zone__btn" aria-busy={busy || undefined} disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </button>
        ) : (
          <PrimaryButton busy={busy} disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </PrimaryButton>
        )}
      </div>
    </dialog>
  );
}
