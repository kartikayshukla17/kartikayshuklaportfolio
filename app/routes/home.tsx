import type { Route } from "./+types/home";
import { ContactLetter } from "~/components/ContactLetter";
import { Dots } from "~/components/Dots";
import { Footer } from "~/components/Footer";
import { Intro } from "~/components/Intro";
import { Journey } from "~/components/Journey";
import { Masthead } from "~/components/Masthead";
import { ProjectPreview } from "~/components/ProjectPreview";
import { ScrollProgress } from "~/components/ScrollProgress";
import { Stack } from "~/components/Stack";
import { Work } from "~/components/Work";
import { Writing } from "~/components/Writing";
import { site } from "~/data/site";
import { useInPageScroll } from "~/hooks/useInPageScroll";
import { sendLetter } from "~/lib/contact";

export function meta({}: Route.MetaArgs) {
  const title = "Kartikay Shukla: full-stack developer, web, desktop and infrastructure";
  const description =
    "Kartikay Shukla is a full-stack developer at Verchool Platforms who builds products end to end. Enquiry to Paid, busbar and CruxIO are his.";
  return [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: "Kartikay Shukla, full-stack developer" },
    {
      property: "og:description",
      content:
        "I ship the whole product, from the interface down to the infrastructure. Enquiry to Paid, busbar and CruxIO are mine.",
    },
    { property: "og:type", content: "website" },
    { property: "og:image", content: "/share.jpg" },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}

/**
 * The contact letter posts here. Browser-only (the site is prerendered and has no
 * server): it sends through Web3Forms when VITE_WEB3FORMS_ACCESS_KEY is set at build
 * time, otherwise it returns a mailto link for the visitor's mail app.
 */
export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  return sendLetter(form, {
    accessKey: import.meta.env.VITE_WEB3FORMS_ACCESS_KEY,
    to: site.email,
  });
}

export default function Home() {
  useInPageScroll();

  return (
    <>
      <a className="skip-link" href="#top">
        Skip to content
      </a>
      <div className="page">
        <Masthead />
        <main id="top">
          <Intro />
          <Dots />
          <Work />
          <Dots />
          <Writing />
          <Dots />
          <Journey />
          <Dots />
          <Stack />
          <Dots />
          <section id="contact" className="block" aria-labelledby="contact-h">
            <h2 id="contact-h" className="label">
              Contact
            </h2>
            <ContactLetter />
          </section>
        </main>
        <Footer />
      </div>
      <ProjectPreview />
      <ScrollProgress />
    </>
  );
}
