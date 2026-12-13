import * as Sentry from "@sentry/react-router";
import { data } from "react-router";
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
import { SITE_URL, site } from "~/data/site";
import { useInPageScroll } from "~/hooks/useInPageScroll";
import { cacheControl } from "~/lib/cacheHeaders";
import { sendLetter } from "~/lib/contact";
import { listPublishedPosts } from "~/lib/posts.server";
import { reportFailure } from "~/lib/sentry.client";

export async function loader() {
  try {
    return data(await listPublishedPosts(), { headers: { "Cache-Control": cacheControl("published") } });
  } catch (err) {
    // The home page is the portfolio: a database outage drops the Writing section, not the page.
    Sentry.captureException(err, { tags: { area: "posts" } });
    return data([], { headers: { "Cache-Control": cacheControl("degraded") } });
  }
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return { "Cache-Control": loaderHeaders.get("Cache-Control") ?? cacheControl("not-found") };
}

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
    { property: "og:image", content: `${SITE_URL}/share.jpg` }, // absolute: LinkedIn and X ignore a relative image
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
  const result = await sendLetter(form, {
    accessKey: import.meta.env.VITE_WEB3FORMS_ACCESS_KEY,
    to: site.email,
  });
  // Any Web3Forms refusal is worth knowing about (a bad key is a 4xx), so not an HttpError.
  if (result.status === "failed") reportFailure("contact", new Error("contact send failed"));
  return result;
}

export default function Home({ loaderData: posts }: Route.ComponentProps) {
  useInPageScroll();

  return (
    <>
      <div className="page">
        <Masthead />
        <main id="top">
          <Intro />
          <Dots />
          <Work />
          <Dots />
          <Writing posts={posts} />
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
