/** Lowercase ASCII only; everything else (spaces, symbols, accents) is dropped, not replaced. */
function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** `firstName.company`, e.g. "Priya", "Stripe" -> "priya.stripe". Not yet unique — see uniqueHandle. */
export function buildHandle(firstName: string, company: string): string {
  return `${slug(firstName)}.${slug(company)}`;
}

/** The second `priya.stripe` becomes `priya.stripe2`, matching how many already exist. */
export function uniqueHandle(base: string, existing: readonly string[]): string {
  const taken = new Set(existing);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}

const FREE_MAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "yahoo.com",
  "yahoo.co.in",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
]);

/** "priya@stripe.com" -> "Stripe". Never for free-mail domains; the reader can always change it. */
export function companyFromEmailDomain(email: string): string | undefined {
  const domain = email.split("@")[1]?.toLowerCase();
  if (!domain) return undefined;
  if (FREE_MAIL_DOMAINS.has(domain)) return undefined;

  const labels = domain.split(".");
  const company = labels.length >= 2 ? labels[labels.length - 2] : labels[0];
  return company ? company[0].toUpperCase() + company.slice(1) : undefined;
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email);
}

export function isAdminEmail(email: string, adminEmail: string | undefined): boolean {
  return !!adminEmail && email.toLowerCase() === adminEmail.toLowerCase();
}

export type SignupFields = {
  firstName: string;
  role: string;
  company: string;
  isAdult: boolean;
};

export type SignupFieldError = "firstName" | "role" | "company" | "isAdult";

/**
 * Role and company are skipped for the admin (the sign-up form hides them, and the server
 * overrides them regardless of what's submitted — see the databaseHooks in auth.server.ts).
 */
export function validateSignup(fields: SignupFields, { isAdmin }: { isAdmin: boolean }): SignupFieldError[] {
  const errors: SignupFieldError[] = [];
  if (!fields.firstName.trim()) errors.push("firstName");
  if (!isAdmin) {
    if (!fields.role.trim()) errors.push("role");
    if (!fields.company.trim()) errors.push("company");
  }
  if (!fields.isAdult) errors.push("isAdult");
  return errors;
}
