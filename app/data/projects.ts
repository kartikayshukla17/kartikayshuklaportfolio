export type ProjectId =
  | "enquiry"
  | "cruxio"
  | "rrstack"
  | "busbar"
  | "notarize"
  | "offclock"
  | "firmcommand"
  | "marketplace";

export type Project = {
  id: ProjectId;
  title: string;
  /** One line for the products list. */
  tagline: string;
  /** Full description, shown in the cursor preview. */
  description: string;
  tech: string[];
  /** Short stack shown in the archive index. */
  indexTech: string;
  href: string;
  linkLabel: "Live" | "Source";
  /** Screenshot for the preview; projects without one show a clone command. */
  image?: string;
  /** The product’s own mark (its favicon), shown in the products list. Falls back to the first letter. */
  icon?: string;
  /** GitHub repository name, used by the clone preview. */
  repo?: string;
  tone?: "amber" | "green" | "rust";
  kind: "product" | "archive";
};

export const projects: Project[] = [
  {
    id: "enquiry",
    title: "Enquiry to Paid",
    tagline: "A WhatsApp agent that quotes and collects",
    description:
      "One WhatsApp number takes a small business enquiry from first message to paid booking. The model only reads the message. The price comes from a Rust rate-card engine, and every quote lands in a hash-chained ledger. No business runs on it yet.",
    tech: ["Next.js 15", "TypeScript", "Rust → WASM", "Postgres", "Stripe", "Razorpay"],
    indexTech: "Next.js · Rust · Postgres",
    href: "https://enquiry-to-paid.vercel.app/",
    linkLabel: "Live",
    image: "/assets/projects/enquiry-to-paid.webp",
    tone: "amber",
    icon: "/assets/projects/icons/enquiry.svg",
    kind: "product",
  },
  {
    id: "cruxio",
    title: "CruxIO",
    tagline: "Crash investigation on top of Crashlytics",
    description:
      "Ties crashes to GitHub commits, flags regressions, and ranks what to fix first. iOS, Android, Flutter and React Native.",
    tech: ["Next.js 16", "TypeScript", "Supabase", "Claude", "Firebase", "GSAP"],
    indexTech: "Next.js · Supabase · Firebase",
    href: "https://cruxio.io/",
    linkLabel: "Live",
    image: "/assets/projects/cruxio.webp",
    tone: "amber",
    icon: "/assets/projects/icons/cruxio.png",
    kind: "product",
  },
  {
    id: "rrstack",
    title: "create-rrstack",
    tagline: "React Router 8 apps wired to your providers",
    description:
      "Pick a database, ORM, auth, storage and realtime provider and get a React Router 8 app that installs, typechecks and builds. Each provider sits behind the same interface, so you can swap it later without touching your routes.",
    tech: ["TypeScript", "Node.js", "React Router 8", "Drizzle", "Prisma", "Better Auth"],
    indexTech: "TypeScript · Node.js · React Router",
    href: "https://github.com/kartikayshukla17/react-router-template",
    linkLabel: "Source",
    repo: "react-router-template",
    tone: "green",
    icon: "/assets/projects/icons/rrstack.svg",
    kind: "product",
  },
  {
    id: "busbar",
    title: "busbar",
    tagline: "Wire cloud providers together, and prove it worked",
    description:
      "A local CLI. It plans every webhook, callback URL and secret a stack needs across Stripe, Razorpay, Meta and Google, applies the plan, then checks it against the real deployment. Secrets never leave your machine.",
    tech: ["TypeScript", "Node.js", "React Router 8", "Puppeteer"],
    indexTech: "TypeScript · Node.js · Puppeteer",
    href: "https://github.com/kartikayshukla17/bubsar",
    linkLabel: "Source",
    repo: "bubsar",
    tone: "rust",
    icon: "/assets/projects/icons/busbar.svg",
    kind: "product",
  },
  {
    id: "notarize",
    title: "Notarize Doctor",
    tagline: "Mac signing checks for Electron apps",
    description:
      "CLI plus a dashboard. It scans an Electron repo for macOS signing, notarization and auto-update mistakes, so the build dies on your machine instead of in CI.",
    tech: ["TypeScript", "Node.js", "Electron", "Next.js"],
    indexTech: "TypeScript · Node.js · Electron",
    href: "https://github.com/kartikayshukla17/notarize-doctor",
    linkLabel: "Source",
    repo: "notarize-doctor",
    tone: "green",
    icon: "/assets/projects/icons/notarize.svg",
    kind: "product",
  },
  {
    id: "offclock",
    title: "OffClock",
    tagline: "A status page for your household",
    description:
      "A status page your household can open with no Slack account: working, in a meeting, or done. A shutdown ritual so the day actually ends.",
    tech: ["Next.js", "Prisma", "Firebase", "Stripe"],
    indexTech: "Next.js · Prisma · Stripe",
    href: "https://github.com/kartikayshukla17/offclock",
    linkLabel: "Source",
    repo: "offclock",
    kind: "archive",
  },
  {
    id: "firmcommand",
    title: "FirmCommand",
    tagline: "Task manager for small law firms",
    description:
      "Task manager for small law firms. Leads and associates share work inside an org, with hard data isolation between firms.",
    tech: ["React", "Socket.io", "Node.js", "Express", "MongoDB"],
    indexTech: "React · Socket.io · Node.js",
    href: "https://firmcommand-frontend.onrender.com/",
    linkLabel: "Live",
    image: "/assets/projects/firmcommand.webp",
    kind: "archive",
  },
  {
    id: "marketplace",
    title: "B2B Marketplace",
    tagline: "Buyers, sellers and an admin in one marketplace",
    description:
      "Buyers, sellers and an admin in one marketplace. JWT auth, rate limits, server-side pagination and a full order lifecycle.",
    tech: ["Next.js 15", "TypeScript", "Express", "MongoDB", "Prisma"],
    indexTech: "Next.js · Express · MongoDB",
    href: "https://marketplace-assignment-bsc1.vercel.app/",
    linkLabel: "Live",
    repo: "Marketplace-assignment",
    kind: "archive",
  },
];

export const projectsById = Object.fromEntries(
  projects.map((p) => [p.id, p]),
) as Record<ProjectId, Project>;
