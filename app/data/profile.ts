export type JourneyItem = {
  title: string;
  /** Optional linked organisation appended to the title. */
  org?: { name: string; url: string };
  years: string;
  description?: string;
};

export const journey: JourneyItem[] = [
  {
    title: "Full-stack developer",
    org: { name: "Verchool Platforms", url: "https://verchool.ai" },
    years: "2026",
    description: "Joined a product team. I write the web app, both sides, and I ship it.",
  },
  {
    title: "Full-stack developer, freelance",
    years: "2025",
    description:
      "Freelance in React, Next.js and Node. Paid work, and the messy parts of getting something live.",
  },
  {
    title: "iOS developer",
    years: "2023",
    description:
      "Where I started: iOS apps in Swift and SwiftUI, trying to make something that felt obvious in the hand.",
  },
  {
    title: "B.Tech in Information Technology, JIIT Noida",
    years: "2021–25",
  },
];

export type StackItem = {
  name: string;
  icon: string;
  /** Black logos that need inverting on the dark theme. */
  mono?: boolean;
  /**
   * For tools the project tech lists don't name. "everywhere": part of every project.
   * "some": used in some projects. Leave unset when the projects' tech lists already say it.
   */
  usage?: "everywhere" | "some";
};

export const stack: { group: string; items: StackItem[] }[] = [
  {
    group: "Frontend",
    items: [
      { name: "React", icon: "react" },
      { name: "Next.js", icon: "nextjs", mono: true },
      { name: "TypeScript", icon: "typescript" },
      { name: "JavaScript", icon: "javascript", usage: "everywhere" },
      { name: "Tailwind CSS", icon: "tailwindcss", usage: "everywhere" },
      { name: "HTML", icon: "html5", usage: "everywhere" },
      { name: "CSS", icon: "css3", usage: "everywhere" },
    ],
  },
  {
    group: "Backend",
    items: [
      { name: "Node.js", icon: "nodejs" },
      { name: "Express", icon: "express", mono: true },
      { name: "NestJS", icon: "nestjs", usage: "some" },
      { name: "Hono", icon: "hono", usage: "some" },
      { name: "PostgreSQL", icon: "postgresql" },
      { name: "MongoDB", icon: "mongodb" },
      { name: "Prisma", icon: "prisma", mono: true },
      { name: "Firebase", icon: "firebase" },
    ],
  },
  {
    group: "Tools",
    items: [
      { name: "Git and GitHub", icon: "github", mono: true, usage: "everywhere" },
      { name: "GitHub Actions", icon: "githubactions", usage: "some" },
      { name: "Electron", icon: "electron" },
      { name: "GSAP", icon: "gsap" },
    ],
  },
];
