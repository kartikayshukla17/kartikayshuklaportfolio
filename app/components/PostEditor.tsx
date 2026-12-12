import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useRevalidator } from "react-router";
import { authors } from "~/data/authors";
import { projects } from "~/data/projects";
import type { PostFields } from "~/db/schema";
import { useAutosave, type SaveStatus } from "~/hooks/useAutosave";
import { insertLink, toggleH2, type TextEdit } from "~/lib/editorText";
import { renderMarkdown } from "~/lib/markdown";
import { allowedActions, startsAsTouched, type PostStatus, type PublishProblems } from "~/lib/postState";
import { isValidSlug, slugify } from "~/lib/slug";
import { ConfirmDialog } from "./ConfirmDialog";
import { Input } from "./Input";
import { PrimaryButton } from "./PrimaryButton";
import { SelectField } from "./SelectField";

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: "Saved",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  retrying: "Not saved — retrying",
  conflict: "Edited somewhere else",
  failed: "Couldn’t save",
};

type Props = {
  postId: string;
  initial: PostFields;
  draftVersion: number;
  /** Follows `status` in the posts table: what the header label and buttons show. */
  status: PostStatus;
  /** Follows `firstPublishedAt`: once true the slug can't change, even after an unpublish. */
  slugLocked: boolean;
  /** What deleting a draft takes with it. */
  counts: { likes: number; comments: number };
};

const FIELD_LABELS: Record<keyof PublishProblems, string> = {
  title: "Title",
  slug: "Slug",
  description: "Description",
  body: "Body",
  coverUrl: "Cover",
  coverAlt: "Cover alt text",
  authorId: "Author",
  projectIds: "Projects",
  dateOverride: "Date",
};

type Dialog = "publish" | "unpublish" | "delete" | null;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The post editor: fields, a plain Markdown textarea, a live preview, and autosave. Admin chunks only. */
export function PostEditor({ postId, initial, draftVersion, status: postStatus, slugLocked, counts }: Props) {
  const [title, setTitle] = useState(initial.title);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(() => startsAsTouched(initial.title, initial.slug));
  const [description, setDescription] = useState(initial.description);
  const [body, setBody] = useState(initial.body);
  const [authorId, setAuthorId] = useState(initial.authorId);
  const [projectIds, setProjectIds] = useState(initial.projectIds);
  const [dateOverride, setDateOverride] = useState(initial.dateOverride);
  const [tab, setTab] = useState<"write" | "preview">("write");

  const fields: PostFields = {
    title,
    slug,
    description,
    body,
    coverUrl: initial.coverUrl,
    coverAlt: initial.coverAlt,
    authorId,
    projectIds,
    dateOverride,
  };
  const { status, slugProblem, flush, flushAndWait } = useAutosave(postId, fields, draftVersion);

  const localSlugProblem = !slugLocked && !isValidSlug(slug) ? "invalid" : null;
  const shownProblem = localSlugProblem ?? (slugLocked ? null : slugProblem);
  const slugError =
    shownProblem === "taken"
      ? "Another post already uses this slug. Your text is saved; the address will stay as it was until this is changed."
      : shownProblem === "invalid"
        ? "Use lowercase letters, numbers and single hyphens, up to 80 characters."
        : undefined;

  function onTitle(next: string) {
    setTitle(next);
    if (!slugTouched && !slugLocked) {
      const auto = slugify(next);
      if (auto) setSlug(auto);
    }
  }

  // Preview: debounced, rendered by the same function publishing uses.
  const [previewHtml, setPreviewHtml] = useState(() => renderMarkdown(initial.body).html);
  useEffect(() => {
    const t = setTimeout(() => setPreviewHtml(renderMarkdown(body).html), 150);
    return () => clearTimeout(t);
  }, [body]);

  // Toolbar: pure text edits, then put the selection back once React has rendered the new value.
  const textarea = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<[number, number] | null>(null);
  useLayoutEffect(() => {
    const sel = pendingSelection.current;
    if (!sel || !textarea.current) return;
    pendingSelection.current = null;
    textarea.current.focus();
    textarea.current.setSelectionRange(sel[0], sel[1]);
  }, [body]);
  function applyEdit(edit: (text: string, start: number, end: number) => TextEdit) {
    const el = textarea.current;
    if (!el) return;
    const out = edit(el.value, el.selectionStart, el.selectionEnd);
    pendingSelection.current = [out.selectionStart, out.selectionEnd];
    setBody(out.text);
  }

  // Publish, unpublish, delete
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [problems, setProblems] = useState<PublishProblems | null>(null);
  const triggers = { publish: useRef<HTMLButtonElement>(null), unpublish: useRef<HTMLButtonElement>(null), delete: useRef<HTMLButtonElement>(null) };
  const statusLabel = useRef<HTMLSpanElement>(null);

  // A problem is about the text it was found in: once anything is edited, the list is out of date.
  const editedJson = JSON.stringify(fields);
  useEffect(() => setProblems(null), [editedJson]);

  // The button that was pressed is gone after a publish or unpublish: put focus on the new state.
  const firstStatus = useRef(postStatus);
  useEffect(() => {
    if (firstStatus.current === postStatus) return;
    firstStatus.current = postStatus;
    statusLabel.current?.focus();
  }, [postStatus]);

  function problemText(field: keyof PublishProblems) {
    return problems?.[field]?.join(" ");
  }

  function openDialog(next: Dialog) {
    setDialogError(null);
    setDialog(next);
  }

  /** POSTs (or DELETEs) and reports what the server said; null for a network failure. */
  async function call(url: string, method: "POST" | "DELETE") {
    try {
      const res = await fetch(url, { method });
      return { res, body: (await res.json().catch(() => null)) as { error?: string; problems?: PublishProblems } | null };
    } catch {
      return null;
    }
  }

  async function publish() {
    setBusy(true);
    setDialogError(null);
    try {
      // What's on screen goes first: publish copies the saved working copy.
      if (!(await flushAndWait())) {
        setDialogError("Couldn’t save your latest changes, so nothing was published. Try again once it says Saved.");
        return;
      }
      const out = await call(`/api/admin/posts/${postId}/publish`, "POST");
      if (!out) return setDialogError("Couldn’t reach the server. Nothing was published; try again.");
      if (out.res.status === 422 && out.body?.problems) {
        setProblems(out.body.problems);
        setDialog(null);
      } else if (!out.res.ok) {
        setDialogError(out.body?.error ?? "Couldn’t publish. Try again.");
      } else {
        setDialog(null);
        void revalidator.revalidate();
      }
    } finally {
      setBusy(false);
    }
  }

  async function unpublish() {
    setBusy(true);
    setDialogError(null);
    try {
      const out = await call(`/api/admin/posts/${postId}/unpublish`, "POST");
      if (!out) return setDialogError("Couldn’t reach the server. It’s still published; try again.");
      if (!out.res.ok) return setDialogError(out.body?.error ?? "Couldn’t unpublish. Try again.");
      setDialog(null);
      void revalidator.revalidate();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setDialogError(null);
    try {
      const out = await call(`/api/admin/posts/${postId}`, "DELETE");
      if (!out) return setDialogError("Couldn’t reach the server. Nothing was deleted; try again.");
      if (!out.res.ok) return setDialogError(out.body?.error ?? "Couldn’t delete. Try again.");
      void navigate("/admin/posts");
    } finally {
      setBusy(false);
    }
  }

  const actions = allowedActions(postStatus, false);
  const problemList = problems ? (Object.entries(problems) as [keyof PublishProblems, string[]][]) : [];

  const ids = { tabWrite: useId(), tabPreview: useId(), panelWrite: useId(), panelPreview: useId() };
  const conflict = status === "conflict";

  return (
    <div className="editor">
      <div className="editor__bar">
        <a className="post__back" href="/admin/posts">
          <span aria-hidden="true">←</span> Your posts
        </a>
        <div className="editor__status">
          <span role="status" aria-live="polite" data-status={status}>
            {STATUS_TEXT[status]}
          </span>
          {conflict && (
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => window.location.reload()}>
              Reload
            </button>
          )}
          <span className="post__meta" ref={statusLabel} tabIndex={-1}>
            {postStatus === "published" ? "Published" : "Draft"}
          </span>
          <div className="editor__actions">
            {actions.includes("delete") && (
              <button ref={triggers.delete} type="button" className="btn btn--secondary danger-zone__btn" onClick={() => openDialog("delete")}>
                Delete
              </button>
            )}
            {actions.includes("publish") && (
              <PrimaryButton ref={triggers.publish} disabled={conflict} onClick={() => openDialog("publish")}>
                Publish
              </PrimaryButton>
            )}
            {actions.includes("unpublish") && (
              <button ref={triggers.unpublish} type="button" className="btn btn--secondary" onClick={() => openDialog("unpublish")}>
                Unpublish
              </button>
            )}
          </div>
        </div>
      </div>
      {problemList.length > 0 && (
        <div className="editor__problems" role="alert">
          Can’t publish yet:
          <ul>
            {problemList.map(([field, list]) => (
              <li key={field}>
                {FIELD_LABELS[field]}: {list.join(" ")}
              </li>
            ))}
          </ul>
        </div>
      )}
      {conflict && (
        <p className="auth__error" role="alert">
          This post was edited somewhere else. Reload to get the latest. Until then nothing here is saved, so copy anything you
          need to keep.
        </p>
      )}

      <div className="editor__fields">
        <Input label="Title" value={title} onChange={(e) => onTitle(e.target.value)} onBlur={flush} autoComplete="off" error={problemText("title")} />
        <Input
          label="Slug"
          value={slug}
          readOnly={slugLocked}
          onChange={(e) => {
            setSlug(e.target.value);
            setSlugTouched(true);
          }}
          onBlur={flush}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          hint={slugLocked ? `/blog/${slug} — locked once published` : `/blog/${slug}`}
          error={slugError ?? problemText("slug")}
        />
        <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} onBlur={flush} error={problemText("description")} />
        <div className="editor__row">
          <div className="input">
            <label className="input__label" htmlFor={`${ids.panelWrite}-author`}>
              Author
            </label>
            <SelectField id={`${ids.panelWrite}-author`} value={authorId} onChange={(e) => setAuthorId(e.target.value)} onBlur={flush}>
              {authors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </SelectField>
            <FieldProblem id={`${ids.panelWrite}-author-problem`} text={problemText("authorId")} />
          </div>
          <Input
            label="Date"
            type="date"
            value={dateOverride ?? ""}
            onChange={(e) => setDateOverride(e.target.value || null)}
            onBlur={flush}
            hint={dateOverride ? undefined : "Auto: the day it’s first published"}
            error={problemText("dateOverride")}
          />
        </div>
        <fieldset className="editor__projects">
          <legend className="input__label">Projects</legend>
          <div className="editor__checks">
            {projects.map((p) => (
              <label key={p.id} className="auth__check">
                <input
                  type="checkbox"
                  checked={projectIds.includes(p.id)}
                  onChange={(e) =>
                    setProjectIds((ids) => (e.target.checked ? [...ids, p.id] : ids.filter((id) => id !== p.id)))
                  }
                  onBlur={flush}
                />
                {p.title}
              </label>
            ))}
          </div>
          <FieldProblem id={`${ids.panelWrite}-projects-problem`} text={problemText("projectIds")} />
        </fieldset>
      </div>

      <div className="editor__tabs" role="tablist" aria-label="Write or preview">
        {(["write", "preview"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={t === "write" ? ids.tabWrite : ids.tabPreview}
            aria-selected={tab === t}
            aria-controls={t === "write" ? ids.panelWrite : ids.panelPreview}
            tabIndex={tab === t ? 0 : -1}
            className="editor__tab"
            onClick={() => setTab(t)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                const next = t === "write" ? "preview" : "write";
                setTab(next);
                document.getElementById(next === "write" ? ids.tabWrite : ids.tabPreview)?.focus();
              }
            }}
          >
            {t === "write" ? "Write" : "Preview"}
          </button>
        ))}
      </div>

      <div className="editor__panes">
        <div
          className="editor__pane"
          role="tabpanel"
          id={ids.panelWrite}
          aria-labelledby={ids.tabWrite}
          data-active={tab === "write" || undefined}
        >
          <div className="editor__toolbar" role="toolbar" aria-label="Formatting">
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => applyEdit(insertLink)}>
              Link
            </button>
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => applyEdit(toggleH2)}>
              H2
            </button>
          </div>
          <textarea
            ref={textarea}
            className="field editor__textarea"
            aria-label="Post body, in Markdown"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onBlur={flush}
            spellCheck
            aria-invalid={problems?.body ? true : undefined}
            aria-describedby={problems?.body ? `${ids.panelWrite}-body-problem` : undefined}
          />
          <FieldProblem id={`${ids.panelWrite}-body-problem`} text={problemText("body")} />
        </div>
        <div
          className="editor__pane"
          role="tabpanel"
          id={ids.panelPreview}
          aria-labelledby={ids.tabPreview}
          data-active={tab === "preview" || undefined}
        >
          <p className="label editor__preview-label">Preview</p>
          <div className="prose post__body editor__preview" dangerouslySetInnerHTML={{ __html: previewHtml }} />
        </div>
      </div>

      <ConfirmDialog
        open={dialog === "publish"}
        title="Publish this post?"
        confirmLabel="Publish"
        busy={busy}
        error={dialog === "publish" ? dialogError : null}
        onConfirm={() => void publish()}
        onClose={() => setDialog(null)}
        returnFocusRef={triggers.publish}
      >
        <p>It goes live at /blog/{slug} for everyone, within about a minute. Anything unsaved is saved first.</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === "unpublish"}
        title="Unpublish this post?"
        confirmLabel="Unpublish"
        busy={busy}
        error={dialog === "unpublish" ? dialogError : null}
        onConfirm={() => void unpublish()}
        onClose={() => setDialog(null)}
        returnFocusRef={triggers.unpublish}
      >
        <p>Readers get a “not found” page within about a minute. Your text, likes and comments are kept, and you can publish it again.</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === "delete"}
        title="Delete this draft?"
        confirmLabel="Delete draft"
        danger
        busy={busy}
        error={dialog === "delete" ? dialogError : null}
        onConfirm={() => void remove()}
        onClose={() => setDialog(null)}
        returnFocusRef={triggers.delete}
      >
        <p>
          This deletes the post for good, along with {plural(counts.likes, "like")} and {plural(counts.comments, "comment")}.
        </p>
      </ConfirmDialog>
    </div>
  );
}

function FieldProblem({ id, text }: { id: string; text: string | undefined }) {
  if (!text) return null;
  return (
    <p id={id} className="editor__problem">
      {text}
    </p>
  );
}
