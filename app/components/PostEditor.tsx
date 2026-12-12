import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { authors } from "~/data/authors";
import { projects } from "~/data/projects";
import type { PostFields } from "~/db/schema";
import { useAutosave, type SaveStatus } from "~/hooks/useAutosave";
import { insertLink, toggleH2, type TextEdit } from "~/lib/editorText";
import { renderMarkdown } from "~/lib/markdown";
import { startsAsTouched } from "~/lib/postState";
import { isValidSlug, slugify } from "~/lib/slug";
import { Input } from "./Input";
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
  published: boolean;
};

/** The post editor: fields, a plain Markdown textarea, a live preview, and autosave. Admin chunks only. */
export function PostEditor({ postId, initial, draftVersion, published }: Props) {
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
  const { status, slugProblem, flush } = useAutosave(postId, fields, draftVersion);

  const localSlugProblem = !published && !isValidSlug(slug) ? "invalid" : null;
  const shownProblem = localSlugProblem ?? (published ? null : slugProblem);
  const slugError =
    shownProblem === "taken"
      ? "Another post already uses this slug. Your text is saved; the address will stay as it was until this is changed."
      : shownProblem === "invalid"
        ? "Use lowercase letters, numbers and single hyphens, up to 80 characters."
        : undefined;

  function onTitle(next: string) {
    setTitle(next);
    if (!slugTouched && !published) {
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
          <span className="post__meta">{published ? "Published" : "Draft"}</span>
        </div>
      </div>
      {conflict && (
        <p className="auth__error" role="alert">
          This post was edited somewhere else. Reload to get the latest. Until then nothing here is saved, so copy anything you
          need to keep.
        </p>
      )}

      <div className="editor__fields">
        <Input label="Title" value={title} onChange={(e) => onTitle(e.target.value)} onBlur={flush} autoComplete="off" />
        <Input
          label="Slug"
          value={slug}
          readOnly={published}
          onChange={(e) => {
            setSlug(e.target.value);
            setSlugTouched(true);
          }}
          onBlur={flush}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          hint={published ? `/blog/${slug} — locked once published` : `/blog/${slug}`}
          error={slugError}
        />
        <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} onBlur={flush} />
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
          </div>
          <Input
            label="Date"
            type="date"
            value={dateOverride ?? ""}
            onChange={(e) => setDateOverride(e.target.value || null)}
            onBlur={flush}
            hint={dateOverride ? undefined : "Auto: the day it’s first published"}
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
          />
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
    </div>
  );
}
