export const site = {
  name: "Kartikay Shukla",
  role: "full-stack developer",
  email: "kartikayshukla17@gmail.com",
  github: "https://github.com/kartikayshukla17",
  linkedin: "https://www.linkedin.com/in/kartikay-shukla-27357a243/",
  employer: { name: "Verchool Platforms", url: "https://verchool.ai" },
} as const;

/** Origin for absolute URLs (og:image, og:url). Set VITE_SITE_URL once a real domain is live. */
export const SITE_URL = (
  import.meta.env?.VITE_SITE_URL ?? "https://kartikay-shukla-portfolio.vercel.app"
).replace(/\/$/, "");

export const navItems = [
  { id: "work", label: "Work" },
  { id: "writing", label: "Writing" },
  { id: "journey", label: "Journey" },
  { id: "stack", label: "Stack" },
  { id: "contact", label: "Contact" },
] as const;
