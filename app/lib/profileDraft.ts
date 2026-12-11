/**
 * The sign-in dialog's unsaved profile answers, kept in sessionStorage so closing the dialog (to edit
 * the comment, say) and opening it again doesn't lose them. Tied to the account's email, so another
 * account signing in on the same tab never sees them; dropped once the profile is saved.
 */

export type ProfileDraft = {
  firstName: string;
  role: "" | "student" | "professional";
  company: string;
  companyTouched: boolean;
  isAdult: boolean;
  wantsNewPosts: boolean;
  /** serializeAvatarSettings() output, or null if the picker was never touched. */
  avatar: string | null;
};

const KEY = "signin-profile-draft";

export function readProfileDraft(storage: Pick<Storage, "getItem">, email: string): ProfileDraft | null {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { email?: unknown; draft?: Partial<Record<keyof ProfileDraft, unknown>> };
    const d = saved?.draft;
    if (saved?.email !== email || !d) return null;
    return {
      firstName: typeof d.firstName === "string" ? d.firstName : "",
      role: d.role === "student" || d.role === "professional" ? d.role : "",
      company: typeof d.company === "string" ? d.company : "",
      companyTouched: d.companyTouched === true,
      isAdult: d.isAdult === true,
      wantsNewPosts: d.wantsNewPosts === true,
      avatar: typeof d.avatar === "string" ? d.avatar : null,
    };
  } catch {
    return null;
  }
}

export function writeProfileDraft(storage: Pick<Storage, "setItem">, email: string, draft: ProfileDraft): void {
  try {
    storage.setItem(KEY, JSON.stringify({ email, draft }));
  } catch {
    // Private mode or a full quota: the answers just aren't kept.
  }
}

export function clearProfileDraft(storage: Pick<Storage, "removeItem">): void {
  try {
    storage.removeItem(KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}
