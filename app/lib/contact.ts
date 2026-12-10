export const WEB3FORMS_URL = "https://api.web3forms.com/submit";

export const DEFAULT_PROMPT = "What do you need built, and by when?";

export const TOPICS = [
  { value: "A full-time role", label: "a full-time role", prompt: "Role, team, and what you’re hoping for." },
  { value: "A freelance build", label: "a freelance build", prompt: DEFAULT_PROMPT },
  { value: "A collaboration", label: "a collaboration", prompt: "What are you working on, and where could I help?" },
  { value: "Just saying hi", label: "just saying hi", prompt: "Say anything." },
] as const;

export type Letter = {
  name: string;
  company: string;
  email: string;
  topic: string;
  message: string;
};

export type LetterField = "name" | "email" | "message";
export type LetterError = { field: LetterField; need: string };

export type LetterResult =
  | { status: "invalid"; errors: LetterError[] }
  | { status: "sent"; email: string }
  | { status: "failed" }
  | { status: "mailto"; href: string }
  | { status: "ignored" };

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function readLetter(form: FormData): Letter & { botcheck: boolean } {
  const s = (k: string) => String(form.get(k) ?? "").trim();
  return {
    name: s("name"),
    company: s("company"),
    email: s("email"),
    topic: s("topic"),
    message: s("message"),
    botcheck: form.get("botcheck") != null,
  };
}

export function validate(letter: Letter): LetterError[] {
  const errors: LetterError[] = [];
  if (!letter.name) errors.push({ field: "name", need: "your name" });
  if (!letter.email) errors.push({ field: "email", need: "your email" });
  else if (!EMAIL_RE.test(letter.email))
    errors.push({ field: "email", need: "an email address with an @ and a domain" });
  if (!letter.message) errors.push({ field: "message", need: "a line about what you need" });
  return errors;
}

export function describeErrors(errors: readonly { need: string }[]): string {
  const needs = errors.map((e) => e.need);
  const list =
    needs.length > 1 ? `${needs.slice(0, -1).join(", ")} and ${needs[needs.length - 1]}` : needs[0];
  return `Still needed: ${list}.`;
}

export function subjectFor(letter: Letter): string {
  return `Portfolio: ${letter.topic || "New message"} from ${letter.name}`;
}

export function bodyFor(letter: Letter): string {
  const lines: string[] = [];
  if (letter.topic) lines.push(`Topic: ${letter.topic}`);
  if (letter.company) lines.push(`Company: ${letter.company}`);
  return lines.length ? `${lines.join("\n")}\n\n${letter.message}` : letter.message;
}

export function mailtoFor(letter: Letter, to: string): string {
  const body = `${bodyFor(letter)}\n\n${letter.name}\n${letter.email}`;
  return `mailto:${to}?subject=${encodeURIComponent(subjectFor(letter))}&body=${encodeURIComponent(body)}`;
}

/**
 * Sends the letter through Web3Forms when an access key is configured,
 * otherwise hands it to the visitor's mail app.
 */
export async function sendLetter(
  form: FormData,
  { accessKey, to, fetchImpl = fetch }: { accessKey?: string; to: string; fetchImpl?: typeof fetch },
): Promise<LetterResult> {
  const { botcheck, ...letter } = readLetter(form);
  const errors = validate(letter);
  if (errors.length) return { status: "invalid", errors };
  if (botcheck) return { status: "ignored" };
  if (!accessKey) return { status: "mailto", href: mailtoFor(letter, to) };

  try {
    const res = await fetchImpl(WEB3FORMS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        access_key: accessKey,
        name: letter.name,
        email: letter.email,
        subject: subjectFor(letter),
        message: bodyFor(letter),
      }),
    });
    return res.status === 200 ? { status: "sent", email: letter.email } : { status: "failed" };
  } catch {
    return { status: "failed" };
  }
}
