import { useCallback, useEffect, useRef, useState } from "react";
import type { PostFields } from "~/db/schema";
import { findOwnWrite, type SlugProblem } from "~/lib/postState";

export type SaveStatus = "saved" | "unsaved" | "saving" | "retrying" | "conflict" | "failed";

const IDLE_MS = 1500;
const MAX_BACKOFF_MS = 30_000;

/**
 * Autosaves the working copy: 1.5s after the last edit, on blur (`flush`) and when the tab is hidden
 * (with `keepalive`, so the request outlives the page). It sends the draftVersion it last got back.
 * A 409 stops autosave until the page is reloaded; a network error or 5xx retries with backoff;
 * any other refusal stops it and says so. The text stays in the editor in every case.
 */
export function useAutosave(postId: string, fields: PostFields, initialVersion: number) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [slugProblem, setSlugProblem] = useState<SlugProblem | null>(null);
  const [coverProblem, setCoverProblem] = useState(false);

  const latest = useRef(fields);
  const savedJson = useRef(JSON.stringify(fields));
  const version = useRef(initialVersion);
  const inflight = useRef(false);
  const stopped = useRef(false);
  const attempts = useRef(0);
  // Sends whose outcome we never saw (network error, unreadable response): the server may have stored them.
  const unknown = useRef<PostFields[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  latest.current = fields;

  const isDirty = () => JSON.stringify(latest.current) !== savedJson.current;

  const save = useCallback(
    async (keepalive = false) => {
      clearTimeout(timer.current);
      if (stopped.current || inflight.current || !isDirty()) return;
      const sent = latest.current;
      const sentJson = JSON.stringify(sent);
      inflight.current = true;
      setStatus((s) => (s === "retrying" ? s : "saving"));
      try {
        const res = await fetch(`/api/admin/posts/${postId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fields: sent, draftVersion: version.current }),
          keepalive,
        });
        if (res.status === 409) {
          const current = (await res.json().catch(() => null)) as { draftVersion?: number; draft?: PostFields } | null;
          const own =
            current?.draft && typeof current.draftVersion === "number" ? findOwnWrite([...unknown.current, sent], current.draft) : null;
          if (own && current?.draftVersion !== undefined) {
            // An earlier send did commit and only its response was lost: carry on from the server's version.
            version.current = current.draftVersion;
            savedJson.current = JSON.stringify(own);
            unknown.current = [];
            attempts.current = 0;
            if (isDirty()) {
              setStatus("unsaved");
              timer.current = setTimeout(() => void save(), 0);
            } else {
              setStatus("saved");
            }
            return;
          }
          stopped.current = true;
          setStatus("conflict");
          return;
        }
        if (res.status >= 500) throw new Error(`autosave ${res.status}`);
        if (!res.ok) {
          stopped.current = true;
          setStatus("failed");
          return;
        }
        const body = (await res.json()) as { draftVersion: number; slugProblem: SlugProblem | null; coverProblem?: boolean };
        version.current = body.draftVersion;
        savedJson.current = sentJson;
        attempts.current = 0;
        unknown.current = [];
        setSlugProblem(body.slugProblem);
        setCoverProblem(body.coverProblem === true);
        if (isDirty()) {
          setStatus("unsaved");
          timer.current = setTimeout(() => void save(), 0);
        } else {
          setStatus("saved");
        }
      } catch {
        // Network failure, 5xx or an unreadable response: the server may or may not have it. Keep the
        // text and try again later, a little slower each time; a 409 is then checked against this send.
        unknown.current = [...unknown.current.slice(-4), sent];
        attempts.current += 1;
        setStatus("retrying");
        timer.current = setTimeout(() => void save(), Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempts.current));
      } finally {
        inflight.current = false;
      }
    },
    [postId],
  );

  const json = JSON.stringify(fields);
  useEffect(() => {
    if (stopped.current || json === savedJson.current) return;
    setStatus((s) => (s === "retrying" || s === "saving" ? s : "unsaved"));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), IDLE_MS);
    return () => clearTimeout(timer.current);
  }, [json, save]);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") void save(true);
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!stopped.current && (isDirty() || inflight.current)) e.preventDefault();
      // A stopped (conflict) editor still holds text the server doesn't have.
      else if (stopped.current && isDirty()) e.preventDefault();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [save]);

  /**
   * Saves whatever is pending and waits for it. True when the server has everything on screen; false
   * when saving is stopped (conflict, refusal) or failing (it keeps retrying in the background).
   */
  const flushAndWait = useCallback(async (): Promise<boolean> => {
    for (let i = 0; i < 5; i++) {
      while (inflight.current) await new Promise((r) => setTimeout(r, 50));
      if (stopped.current) return false;
      if (!isDirty()) return true;
      await save();
      if (stopped.current || attempts.current > 0) return false;
    }
    return !isDirty();
  }, [save]);

  /**
   * The server replaced the working copy (Discard changes): adopt its text and version as the saved
   * state, so the old text isn't saved back and the next save carries the new version.
   */
  const reset = useCallback((next: PostFields, nextVersion: number) => {
    clearTimeout(timer.current);
    savedJson.current = JSON.stringify(next);
    version.current = nextVersion;
    stopped.current = false;
    attempts.current = 0;
    unknown.current = [];
    setSlugProblem(null);
    setStatus("saved");
  }, []);

  return { status, slugProblem, coverProblem, flush: () => void save(), flushAndWait, reset };
}
