/** One unsent comment per post, kept in localStorage so nothing typed is lost. */

/**
 * localStorage, or null where the browser blocks site data: there even reading
 * `window.localStorage` throws a SecurityError, before any getItem could be caught.
 */
export function safeStorage(get: () => Storage | undefined = () => window.localStorage): Storage | null {
  try {
    return get() ?? null;
  } catch {
    return null;
  }
}

export function draftKey(slug: string): string {
  return `comment-draft:${slug}`;
}

export function readDraft(storage: Pick<Storage, "getItem">, slug: string): string {
  try {
    return storage.getItem(draftKey(slug)) ?? "";
  } catch {
    return "";
  }
}

export function writeDraft(storage: Pick<Storage, "setItem" | "removeItem">, slug: string, text: string): void {
  try {
    if (text === "") storage.removeItem(draftKey(slug));
    else storage.setItem(draftKey(slug), text);
  } catch {
    // Private mode or a full quota: the draft just isn't saved.
  }
}

export function clearDraft(storage: Pick<Storage, "removeItem">, slug: string): void {
  try {
    storage.removeItem(draftKey(slug));
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}
