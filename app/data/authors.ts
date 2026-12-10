import { site } from "./site.ts";

export type Author = {
  id: string;
  name: string;
  company?: string;
  photo: string;
  bio: string;
  links?: { label: string; url: string }[];
};

export const DEFAULT_AUTHOR_ID = "kartikay";

export const authors: Author[] = [
  {
    id: DEFAULT_AUTHOR_ID,
    name: site.name,
    company: site.employer.name,
    photo: "/assets/kartikay-avatar.webp",
    bio: "builds products end to end, from the interface to the infrastructure.",
  },
];

export const authorsById: Record<string, Author> = Object.fromEntries(authors.map((a) => [a.id, a]));
