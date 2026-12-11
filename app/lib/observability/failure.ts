/** A response that wasn't OK, thrown so the catch can tell a server fault (5xx) from a refusal (4xx). */
export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, label: string) {
    super(`${label} failed: ${status}`);
    this.name = "HttpError";
    this.status = status;
  }
}

/**
 * Whether a failure the UI already handled is still worth a Sentry report: only when something on
 * our side broke. A 4xx is a refusal the UI explains (wrong code, rate limit); an abort is the reader
 * leaving; anything while offline is their connection. A 5xx, or an exception with the reader
 * online, is ours. `err` may also be a better-auth `{ status }` error object.
 */
export function shouldReport(err: unknown, online: boolean): boolean {
  if (!online) return false;
  if (err && typeof err === "object" && "name" in err && err.name === "AbortError") return false;
  if (err && typeof err === "object" && "status" in err && typeof err.status === "number") return err.status >= 500;
  return true;
}

/**
 * Runs `run`; if it rejects, hands the error and `tags` to `capture` once and rethrows the same error,
 * so callers behave exactly as they did before the report was added.
 */
export async function captureAndRethrow<T>(
  run: () => Promise<T>,
  tags: Record<string, string>,
  capture: (err: unknown, tags: Record<string, string>) => void,
): Promise<T> {
  try {
    return await run();
  } catch (err) {
    capture(err, tags);
    throw err;
  }
}
