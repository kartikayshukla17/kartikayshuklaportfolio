import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useRevalidator } from "react-router";
import { authors } from "~/data/authors";
import { projects } from "~/data/projects";
import type { PostFields } from "~/db/schema";
import { useAutosave, type SaveStatus } from "~/hooks/useAutosave";
import { useImageUploads } from "~/hooks/useImageUploads";
import { insertLink, toggleH2, type TextEdit } from "~/lib/editorText";
import { renderMarkdown } from "~/lib/markdown";
import { formatPostDate } from "~/lib/posts";
import { allowedActions, hasUnpublishedChanges, startsAsTouched, type LiveCopy, type PostStatus, type PublishProblems } from "~/lib/postState";
import { isValidSlug, slugify } from "~/lib/slug";
import { ConfirmDialog } from "./ConfirmDialog";
import { CoverField } from "./CoverField";
import { PostDemos } from "./demos/PostDemos";
import { PhotoUploadIcon } from "./icons";
import { ImageDetailsDialog } from "./ImageDetailsDialog";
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
  /** The live columns of a published post, to tell when the working copy differs; null for a draft. */
  live: LiveCopy | null;
  /** The date the post went live with (kept after an unpublish); null if it was never published. */
  liveDate: string | null;
  /** The Blob store host a picture may come from, for the preview (null: none is shown). */
  imageHost: string | null;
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

type Dialog = "publish" | "publishChanges" | "discard" | "unpublish" | "delete" | null;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The post editor: fields, a plain Markdown textarea, a live preview, and autosave. Admin chunks only. */
export function PostEditor({ postId, initial, draftVersion, status: postStatus, slugLocked, counts, live, liveDate, imageHost }: Props) {
  const [title, setTitle] = useState(initial.title);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(() => startsAsTouched(initial.title, initial.slug));
  const [description, setDescription] = useState(initial.description);
  const [body, setBody] = useState(initial.body);
  const [authorId, setAuthorId] = useState(initial.authorId);
  const [projectIds, setProjectIds] = useState(initial.projectIds);
  const [dateOverride, setDateOverride] = useState(initial.dateOverride);
  const [cover, setCover] = useState({ url: initial.coverUrl, alt: initial.coverAlt });
  const [tab, setTab] = useState<"write" | "preview">("write");

  const fields: PostFields = {
    title,
    slug,
    description,
    body,
    coverUrl: cover.url,
    coverAlt: cover.alt,
    authorId,
    projectIds,
    dateOverride,
  };
  const { status, slugProblem, coverProblem, flush, flushAndWait, reset } = useAutosave(postId, fields, draftVersion);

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

  const hasChanges = postStatus === "published" && live !== null && hasUnpublishedChanges(fields, live);

  /** The server replaced the working copy (Discard): show it, and tell autosave it's the saved state. */
  function adopt(next: PostFields, version: number) {
    setTitle(next.title);
    setSlug(next.slug);
    setSlugTouched(startsAsTouched(next.title, next.slug));
    setDescription(next.description);
    setBody(next.body);
    setPreviewHtml(renderMarkdown(next.body, { imageHost }).html);
    setCover({ url: next.coverUrl, alt: next.coverAlt });
    setAuthorId(next.authorId);
    setProjectIds(next.projectIds);
    setDateOverride(next.dateOverride);
    reset(next, version);
  }

  // Preview: debounced, rendered by the same function publishing uses.
  const [previewHtml, setPreviewHtml] = useState(() => renderMarkdown(initial.body, { imageHost }).html);
  useEffect(() => {
    const t = setTimeout(() => setPreviewHtml(renderMarkdown(body, { imageHost }).html), 150);
    return () => clearTimeout(t);
  }, [body, imageHost]);

  // Toolbar: pure text edits, then put the selection back once React has rendered the new value.
  const textarea = useRef<HTMLTextAreaElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const pendingSelection = useRef<{ range: [number, number]; focus: boolean } | null>(null);
  const bodyRef = useRef(body);
  bodyRef.current = body;
  useLayoutEffect(() => {
    const pending = pendingSelection.current;
    if (!pending || !textarea.current) return;
    pendingSelection.current = null;
    if (pending.focus) textarea.current.focus();
    textarea.current.setSelectionRange(pending.range[0], pending.range[1]);
  }, [body]);
  /**
   * Runs a pure text edit on the latest text. `focus: false` is for an upload that finishes while
   * the writer is elsewhere: the text changes and their caret keeps its place, but focus isn't taken.
   * Two edits before React has rendered chain, so concurrent uploads don't overwrite each other.
   */
  function editBody(edit: (text: string, start: number, end: number) => TextEdit | null, { focus = true }: { focus?: boolean } = {}) {
    const el = textarea.current;
    if (!el) return;
    const [start, end] = pendingSelection.current?.range ?? [el.selectionStart, el.selectionEnd];
    const out = edit(bodyRef.current, start, end);
    if (!out) return;
    bodyRef.current = out.text;
    pendingSelection.current = { range: [out.selectionStart, out.selectionEnd], focus: focus || (pendingSelection.current?.focus ?? false) };
    setBody(out.text);
  }
  const applyEdit = (edit: (text: string, start: number, end: number) => TextEdit) => editBody(edit);

  // Pictures: paste, drop or the Image button; see useImageUploads.
  const images = useImageUploads(postId, editBody);
  const imageInput = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);
  const imageFiles = (list: FileList | null | undefined) => Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));

  // Publish, unpublish, delete
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [problems, setProblems] = useState<PublishProblems | null>(null);
  const triggers = {
    publish: useRef<HTMLButtonElement>(null),
    publishChanges: useRef<HTMLButtonElement>(null),
    discard: useRef<HTMLButtonElement>(null),
    unpublish: useRef<HTMLButtonElement>(null), delete: useRef<HTMLButtonElement>(null),
  };
  const statusLabel = useRef<HTMLSpanElement>(null);

  // A problem is about the text it was found in: once anything is edited, the list is out of date.
  const editedJson = JSON.stringify(fields);
  useEffect(() => setProblems(null), [editedJson]);

  // The button that was pressed is gone once its action lands (the state changes): put focus on the new state.
  const refocusStatus = useRef(false);
  useEffect(() => {
    if (!refocusStatus.current) return;
    refocusStatus.current = false;
    statusLabel.current?.focus();
  }, [postStatus, hasChanges]);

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
      return { res, body: (await res.json().catch(() => null)) as { error?: string; problems?: PublishProblems; draft?: PostFields; draftVersion?: number } | null };
    } catch {
      return null;
    }
  }

  /** One confirmed action: busy while it runs, any earlier dialog error cleared. */
  async function runAction(run: () => Promise<void>) {
    setBusy(true);
    setDialogError(null);
    try {
      await run();
    } finally {
      setBusy(false);
    }
  }

  const publish = () =>
    runAction(async () => {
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
        refocusStatus.current = true;
        void revalidator.revalidate();
      }
    });

  const unpublish = () =>
    runAction(async () => {
      const out = await call(`/api/admin/posts/${postId}/unpublish`, "POST");
      if (!out) return setDialogError("Couldn’t reach the server. It’s still published; try again.");
      if (!out.res.ok) return setDialogError(out.body?.error ?? "Couldn’t unpublish. Try again.");
      setDialog(null);
      refocusStatus.current = true;
      void revalidator.revalidate();
    });

  const remove = () =>
    runAction(async () => {
      const out = await call(`/api/admin/posts/${postId}`, "DELETE");
      if (!out) return setDialogError("Couldn’t reach the server. Nothing was deleted; try again.");
      if (!out.res.ok) return setDialogError(out.body?.error ?? "Couldn’t delete. Try again.");
      void navigate("/admin/posts");
    });

  const discard = () =>
    runAction(async () => {
      // Let any save in flight land first, so the discard isn't followed by a stale write.
      await flushAndWait();
      const out = await call(`/api/admin/posts/${postId}/discard`, "POST");
      if (!out) return setDialogError("Couldn’t reach the server. Nothing was discarded; try again.");
      if (!out.res.ok || !out.body?.draft || typeof out.body.draftVersion !== "number") {
        return setDialogError(out.body?.error ?? "Couldn’t discard. Try again.");
      }
      adopt(out.body.draft, out.body.draftVersion);
      setDialog(null);
      refocusStatus.current = true;
    });

  // A picture still uploading, or waiting on its alt text, has only a placeholder in the body.
  const pictureBusy = images.uploading > 0 || images.current !== null;
  const actions = allowedActions(postStatus, hasChanges);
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
            {hasChanges && " · Unpublished changes"}
          </span>
          {pictureBusy && actions.some((a) => a === "publish" || a === "publishChanges") && (
            <span className="post__meta" role="status">
              Publishing waits for the picture
            </span>
          )}
          <div className="editor__actions">
            {actions.includes("delete") && (
              <button ref={triggers.delete} type="button" className="btn btn--secondary danger-zone__btn" onClick={() => openDialog("delete")}>
                Delete
              </button>
            )}
            {actions.includes("publish") && (
              <PrimaryButton ref={triggers.publish} disabled={conflict || pictureBusy} onClick={() => openDialog("publish")}>
                Publish
              </PrimaryButton>
            )}
            {actions.includes("publishChanges") && (
              <PrimaryButton ref={triggers.publishChanges} disabled={conflict || pictureBusy} onClick={() => openDialog("publishChanges")}>
                Publish changes
              </PrimaryButton>
            )}
            {actions.includes("discard") && (
              <button ref={triggers.discard} type="button" className="btn btn--secondary" disabled={conflict} onClick={() => openDialog("discard")}>
                Discard changes
              </button>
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
        <CoverField
          postId={postId}
          cover={cover}
          onChange={setCover}
          onBlur={flush}
          problem={problemText("coverUrl") ?? (coverProblem ? "The cover wasn’t saved: it isn’t one uploaded for this post. Remove it and add it again." : undefined)}
          altProblem={problemText("coverAlt")}
        />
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
            hint={dateOverride ? undefined : liveDate ? `Leave empty to keep ${formatPostDate(liveDate)}` : "Auto: the day it’s first published"}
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
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => imageInput.current?.click()}>
              <PhotoUploadIcon size={14} />
              Image
            </button>
            <input
              ref={imageInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                // Not filtered by type here: a HEIC from the camera roll can arrive with a blank type.
                images.addFiles(Array.from(e.target.files ?? []));
                e.target.value = ""; // so choosing the same file again still fires a change
              }}
            />
            {images.uploading > 0 && (
              <span className="editor__uploading" role="status">
                {images.uploading === 1 ? "Uploading image…" : `Uploading ${images.uploading} images…`}
              </span>
            )}
          </div>
          {images.error && (
            <p className="auth__error editor__image-error" role="alert">
              {images.error}{" "}
              <button type="button" className="editor__dismiss" onClick={images.clearError}>
                Dismiss
              </button>
            </p>
          )}
          <textarea
            ref={textarea}
            className="field editor__textarea"
            aria-label="Post body, in Markdown"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onBlur={flush}
            data-drop={dropping || undefined}
            onPaste={(e) => {
              // A screenshot or copied image has files and no text; anything with text stays an ordinary paste.
              const files = imageFiles(e.clipboardData.files);
              if (files.length === 0 || e.clipboardData.getData("text/plain")) return;
              e.preventDefault();
              images.addFiles(files);
            }}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes("Files")) return;
              e.preventDefault();
              setDropping(true);
            }}
            onDragLeave={() => setDropping(false)}
            onDrop={(e) => {
              setDropping(false);
              // Any dropped file is ours to answer (a non-image gets a message), or the browser would open it.
              if (e.dataTransfer.files.length === 0) return;
              e.preventDefault();
              images.addFiles(Array.from(e.dataTransfer.files));
            }}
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
          <div ref={preview} className="prose post__body editor__preview" dangerouslySetInnerHTML={{ __html: previewHtml }} />
          <PostDemos bodyRef={preview} html={previewHtml} />
        </div>
      </div>

      <ImageDetailsDialog image={images.current} onConfirm={images.confirm} onCancel={images.cancel} returnFocusRef={textarea} />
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
        open={dialog === "publishChanges"}
        title="Publish your changes?"
        confirmLabel="Publish changes"
        busy={busy}
        error={dialog === "publishChanges" ? dialogError : null}
        onConfirm={() => void publish()}
        onClose={() => setDialog(null)}
        returnFocusRef={triggers.publishChanges}
      >
        <p>Readers get the new version of /blog/{slug} within about a minute. The date stays as it is. Anything unsaved is saved first.</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === "discard"}
        title="Discard your changes?"
        confirmLabel="Discard changes"
        danger
        busy={busy}
        error={dialog === "discard" ? dialogError : null}
        onConfirm={() => void discard()}
        onClose={() => setDialog(null)}
        returnFocusRef={triggers.discard}
      >
        <p>This throws away everything you changed since it was last published, and brings back the live text. It can’t be undone.</p>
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
