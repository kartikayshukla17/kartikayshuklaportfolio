import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { site } from "~/data/site";
import {
  DEFAULT_PROMPT,
  TOPICS,
  describeErrors,
  type LetterField,
  type LetterResult,
} from "~/lib/contact";
import { AutoSizeInput } from "./AutoSizeInput";
import { PrimaryButton } from "./PrimaryButton";

const DRAFT_KEY = "letter-draft";

type Draft = { name: string; company: string; email: string; topic: string; message: string };
const EMPTY: Draft = { name: "", company: "", email: "", topic: "", message: "" };

const IDLE_STATUS = `Goes straight to my inbox. I’ll reply from ${site.email}.`;

/**
 * "Hi Kartikay, I'm ___ from ___" — a sentence-shaped contact form.
 * Submits to the home route's clientAction through a fetcher, so the page never navigates.
 */
export function ContactLetter() {
  const fetcher = useFetcher<LetterResult>();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const formRef = useRef<HTMLFormElement>(null);

  const result = fetcher.data;
  const submitting = fetcher.state !== "idle";
  const sent = result?.status === "sent";
  const invalid = new Set<LetterField>(result?.status === "invalid" ? result.errors.map((e) => e.field) : []);

  // Restore a draft from this tab's session
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null");
      if (saved) setDraft({ ...EMPTY, ...saved });
    } catch {
      /* no storage: start empty */
    }
  }, []);

  useEffect(() => {
    if (sent) return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* no storage */
    }
  }, [draft, sent]);

  // React to the action's answer
  useEffect(() => {
    if (!result) return;
    if (result.status === "invalid") {
      formRef.current?.querySelector<HTMLElement>(`[name="${result.errors[0].field}"]`)?.focus();
    } else if (result.status === "mailto") {
      window.location.href = result.href;
    } else if (result.status === "sent") {
      try {
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        /* no storage */
      }
    }
  }, [result]);

  const set = (key: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));

  const prompt = TOPICS.find((t) => t.value === draft.topic)?.prompt ?? DEFAULT_PROMPT;

  let status = IDLE_STATUS;
  if (submitting) status = "Sending…";
  else if (result?.status === "sent") status = `Message sent. I’ll reply to ${result.email} from ${site.email}.`;
  else if (result?.status === "mailto")
    status = "Your mail app should open with this message. Nothing is sent until you press send there.";

  const errorText =
    result?.status === "invalid"
      ? describeErrors(result.errors)
      : result?.status === "failed"
        ? `Couldn’t send that. Your message is still here, so try again in a minute, or email ${site.email}.`
        : null;

  return (
    <fetcher.Form
      ref={formRef}
      method="post"
      className="letter"
      noValidate
      data-sent={sent ? "" : undefined}
    >
      <p className="letter__line">
        <label htmlFor="f-name">Hi Kartikay, I’m</label>{" "}
        <AutoSizeInput
          id="f-name"
          name="name"
          type="text"
          autoComplete="name"
          placeholder="your name"
          value={draft.name}
          onChange={set("name")}
          aria-invalid={invalid.has("name") || undefined}
          aria-describedby="letter-error"
        />{" "}
        <label htmlFor="f-company">from</label>{" "}
        <AutoSizeInput
          id="f-company"
          name="company"
          type="text"
          autoComplete="organization"
          placeholder="your company"
          value={draft.company}
          onChange={set("company")}
        />
        .
      </p>

      <div className="letter__line letter__topics" role="radiogroup" aria-labelledby="topic-label">
        <span id="topic-label">I’d like to talk about</span>{" "}
        {TOPICS.map((t) => (
          <label className="topic" key={t.value}>
            <input
              type="radio"
              name="topic"
              value={t.value}
              checked={draft.topic === t.value}
              onChange={set("topic")}
            />
            <span>{t.label}</span>
          </label>
        ))}
      </div>

      <p className="letter__line">
        <label htmlFor="f-email">You can reach me at</label>{" "}
        <AutoSizeInput
          id="f-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={draft.email}
          onChange={set("email")}
          aria-invalid={invalid.has("email") || undefined}
          aria-describedby="letter-error"
        />
        .
      </p>

      <div className="letter__details">
        <label htmlFor="f-message">The details</label>
        <textarea
          id="f-message"
          className="field"
          name="message"
          rows={3}
          placeholder={prompt}
          value={draft.message}
          onChange={set("message")}
          aria-invalid={invalid.has("message") || undefined}
          aria-describedby="letter-error"
        />
      </div>

      {/* Honeypot: people never see or reach it */}
      <input className="botcheck" type="checkbox" name="botcheck" tabIndex={-1} autoComplete="off" aria-hidden="true" />

      {/* always in the page, so the alert is announced when its text arrives */}
      <p id="letter-error" className="letter__error" role="alert">
        {errorText}
      </p>

      <div className="letter__actions">
        <PrimaryButton type="submit" disabled={submitting || sent} busy={submitting}>
          {sent ? "Sent" : "Send a message"}
        </PrimaryButton>
        <p className="letter__status" role="status">
          {status}
        </p>
      </div>
    </fetcher.Form>
  );
}
