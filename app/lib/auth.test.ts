import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildHandle,
  companyFromEmailDomain,
  isAdminEmail,
  isValidEmail,
  uniqueHandle,
  validateSignup,
} from "./auth.ts";

test("buildHandle slugs the name and company, lowercase ASCII", () => {
  assert.equal(buildHandle("Priya", "Stripe"), "priya.stripe");
  assert.equal(buildHandle("Rahul", "IIT Delhi"), "rahul.iitdelhi");
});

test("buildHandle strips symbols and accents down to ASCII", () => {
  assert.equal(buildHandle("José!!", "Acme & Co."), "jos.acmeco");
});

test("uniqueHandle keeps the base when there's no clash", () => {
  assert.equal(uniqueHandle("priya.stripe", []), "priya.stripe");
  assert.equal(uniqueHandle("priya.stripe", ["someone.else"]), "priya.stripe");
});

test("uniqueHandle numbers the second clash as 2, not 1", () => {
  assert.equal(uniqueHandle("priya.stripe", ["priya.stripe"]), "priya.stripe2");
});

test("uniqueHandle keeps counting past existing numbered clashes", () => {
  assert.equal(
    uniqueHandle("priya.stripe", ["priya.stripe", "priya.stripe2", "priya.stripe3"]),
    "priya.stripe4",
  );
});

test("companyFromEmailDomain titlecases a work domain", () => {
  assert.equal(companyFromEmailDomain("priya@stripe.com"), "Stripe");
  assert.equal(companyFromEmailDomain("dev@mail.stripe.com"), "Stripe");
});

test("companyFromEmailDomain returns undefined for free-mail domains", () => {
  assert.equal(companyFromEmailDomain("a@gmail.com"), undefined);
  assert.equal(companyFromEmailDomain("a@outlook.com"), undefined);
  assert.equal(companyFromEmailDomain("a@icloud.com"), undefined);
});

test("companyFromEmailDomain returns undefined for a malformed email", () => {
  assert.equal(companyFromEmailDomain("not-an-email"), undefined);
});

test("isAdminEmail compares case-insensitively", () => {
  assert.equal(isAdminEmail("Kartikay@Example.com", "kartikay@example.com"), true);
  assert.equal(isAdminEmail("someone@example.com", "kartikay@example.com"), false);
});

test("isAdminEmail is false when no admin email is configured", () => {
  assert.equal(isAdminEmail("kartikay@example.com", undefined), false);
});

const validFields = {
  firstName: "Priya",
  role: "professional" as const,
  company: "Stripe",
  isAdult: true,
};

test("validateSignup passes with every field filled and 18+ checked", () => {
  assert.deepEqual(validateSignup(validFields, { isAdmin: false }), []);
});

test("validateSignup requires a first name", () => {
  const errors = validateSignup({ ...validFields, firstName: "" }, { isAdmin: false });
  assert.deepEqual(errors, ["firstName"]);
});

test("validateSignup requires a role and company for a regular signup", () => {
  const errors = validateSignup({ ...validFields, role: "", company: "" }, { isAdmin: false });
  assert.deepEqual(errors, ["role", "company"]);
});

test("validateSignup requires the 18+ box to be checked, which gates sending the code", () => {
  const errors = validateSignup({ ...validFields, isAdult: false }, { isAdmin: false });
  assert.deepEqual(errors, ["isAdult"]);
});

test("validateSignup skips role and company for the admin", () => {
  const errors = validateSignup({ ...validFields, role: "", company: "" }, { isAdmin: true });
  assert.deepEqual(errors, []);
});

test("isValidEmail accepts an ordinary address", () => {
  assert.equal(isValidEmail("priya@stripe.com"), true);
});

test("isValidEmail rejects addresses with no @, no domain, or a space", () => {
  assert.equal(isValidEmail("priya"), false);
  assert.equal(isValidEmail("priya@stripe"), false);
  assert.equal(isValidEmail("priya @stripe.com"), false);
});
