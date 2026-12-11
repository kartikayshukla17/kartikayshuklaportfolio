import { HttpError } from "./observability/failure.ts";

/** Steps of the email-first sign-in: email, then the emailed code, then a profile only for a new account. */
export type Step = "email" | "code" | "profile";

export const POST_FAILED = "Couldn’t post that. Try again.";
export const NETWORK_FAILED = "Couldn’t reach the server. Check your connection and try again.";

/**
 * Where the flow starts for this session: signed out → email, unfinished profile → profile.
 * Anything but an explicit `profileComplete: true` counts as unfinished.
 */
export function nextStep(
  session: { user?: { profileComplete?: boolean | null } | null } | null | undefined,
): Step | "done" {
  if (!session?.user) return "email";
  return session.user.profileComplete === true ? "done" : "profile";
}

export type PostResult = { ok: true; comment: unknown } | { ok: false; message: string };

/**
 * Posts the saved draft once sign-in finishes. Never throws: on any failure it returns the message
 * to show under the comment box, and the caller keeps the draft. `report` gets every failure but a
 * rate limit (the caller decides what's worth sending on): the thrown error, or an HttpError.
 */
export async function postAfterSignIn(
  post: () => Promise<Response>,
  report: (err: unknown) => void = () => {},
): Promise<PostResult> {
  let res: Response;
  try {
    res = await post();
  } catch (err) {
    report(err);
    return { ok: false, message: NETWORK_FAILED };
  }
  const data = (await res.json().catch(() => null)) as { comment?: unknown; error?: unknown } | null;
  if (res.ok && data && "comment" in data) return { ok: true, comment: data.comment };
  if (res.status === 429 && typeof data?.error === "string") return { ok: false, message: data.error };
  report(new HttpError(res.status, "post comment after sign-in"));
  return { ok: false, message: POST_FAILED };
}
