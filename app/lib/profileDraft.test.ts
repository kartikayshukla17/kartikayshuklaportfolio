import { test } from "node:test";
import assert from "node:assert/strict";
import { clearProfileDraft, type ProfileDraft, readProfileDraft, writeProfileDraft } from "./profileDraft.ts";

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

const draft: ProfileDraft = {
  firstName: "Priya",
  role: "professional",
  company: "Stripe",
  companyTouched: true,
  isAdult: true,
  wantsNewPosts: false,
  avatar: '{"seed":"priya.stripe","options":{}}',
};

test("profile answers survive closing and reopening the dialog", () => {
  const s = memoryStorage();
  writeProfileDraft(s, "priya@stripe.com", draft);
  assert.deepEqual(readProfileDraft(s, "priya@stripe.com"), draft);
});

test("another account on the same tab doesn't get them", () => {
  const s = memoryStorage();
  writeProfileDraft(s, "priya@stripe.com", draft);
  assert.equal(readProfileDraft(s, "someone@else.com"), null);
});

test("cleared once the profile is saved", () => {
  const s = memoryStorage();
  writeProfileDraft(s, "priya@stripe.com", draft);
  clearProfileDraft(s);
  assert.equal(readProfileDraft(s, "priya@stripe.com"), null);
});

test("tampered or partial data falls back to blanks, never wrong types", () => {
  const s = memoryStorage();
  s.setItem(
    "signin-profile-draft",
    JSON.stringify({ email: "a@b.co", draft: { firstName: 7, role: "admin", isAdult: "yes", avatar: {} } }),
  );
  assert.deepEqual(readProfileDraft(s, "a@b.co"), {
    firstName: "",
    role: "",
    company: "",
    companyTouched: false,
    isAdult: false,
    wantsNewPosts: false,
    avatar: null,
  });
  s.setItem("signin-profile-draft", "{not json");
  assert.equal(readProfileDraft(s, "a@b.co"), null);
});

test("storage that throws reads as no draft", () => {
  const boom = () => {
    throw new Error("denied");
  };
  const s = { getItem: boom, setItem: boom, removeItem: boom };
  assert.equal(readProfileDraft(s, "a@b.co"), null);
  assert.doesNotThrow(() => writeProfileDraft(s, "a@b.co", draft));
  assert.doesNotThrow(() => clearProfileDraft(s));
});
