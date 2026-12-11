/**
 * A ref for a message that replaces the control the reader just used (the button is gone, so focus
 * would fall to the page): moves focus to it once, on mount. The element needs tabIndex={-1}.
 * Stable identity, so a re-render never pulls focus back.
 */
export function focusOnMount(el: HTMLElement | null): void {
  el?.focus();
}
