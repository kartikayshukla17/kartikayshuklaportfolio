import type { Route } from "./+types/privacy";
import { BackLink } from "~/components/BackLink";
import { Footer } from "~/components/Footer";
import { Masthead } from "~/components/Masthead";
import { site, SITE_URL } from "~/data/site";
import { shareTags } from "~/lib/shareMeta";

export function meta({}: Route.MetaArgs) {
  const title = "Privacy — Kartikay Shukla";
  const description = "What this site stores about commenters, and how to delete it.";
  return [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    ...shareTags({ site: SITE_URL, path: "/privacy" }),
  ];
}

export default function Privacy() {
  return (
    <div className="page">
      <Masthead home={false} />
      <main id="top">
        <article className="post">
          <BackLink fallback={{ href: "/blog", label: "All posts" }} />
          <h1 className="post__title">Privacy</h1>
          <p className="post__meta">COMMENTING ON THIS SITE</p>

          <div className="prose post__body">
            <p>
              This page covers the part of the site that asks for anything: signing up to comment.
              Reading posts and liking them needs nothing from you — a like is just a random id in a
              cookie, not tied to any account. Reading does send anonymous counts, described under
              “What's measured”.
            </p>

            <h2>What's stored</h2>
            <p>To comment, you give an email, a first name, whether you're a student or working, and
              a company or college. That becomes:</p>
            <ul>
              <li>Your email — used only to send you a sign-in code, and once to confirm you still
                hold it before deleting your account. It is never shown to anyone, including Kartikay,
                anywhere on the site.</li>
              <li>Your handle — a public name built from your first name and company or college, like
                <code>priya.stripe</code>. It's what appears on your comments instead of your email.</li>
              <li>Whether you confirmed you're 18 or older. That's all that's asked — no date of
                birth, so no birth date is ever stored.</li>
              <li>Whether you asked to be emailed about new posts.</li>
              <li>The text of any comment you post, and when you posted it.</li>
            </ul>
            <p>
              If you upload a photo, it’s stored with Vercel and shown next to your comments. Remove it
              from{" "}
              <a className="ilink" href="/account">
                your account page
              </a>
              .
            </p>
            <p>
              An account is created as soon as you verify your email, even if you stop before
              finishing your profile. Delete it any time from{" "}
              <a className="ilink" href="/account">
                your account page
              </a>
              .
            </p>

            <h2>Why the handle is public</h2>
            <p>Comments need some name to read by, and the email can't be it — showing an email
              publicly would expose it to anyone reading the post. The handle does the same job
              (telling one commenter from another) without the downside.</p>

            <h2>18 or older</h2>
            <p>Commenting is for adults. The checkbox is the only thing asked — no birth date, no ID.
              Without it, your profile isn’t finished and you can’t comment.</p>

            <h2>Emails</h2>
            <p>Every email comes from signing up or commenting, never from anything else:</p>
            <ul>
              <li>A 6-digit code, each time you sign in or confirm a change.</li>
              <li>A note when Kartikay replies to your comment, with a link back to it.</li>
              <li>If you opted in, a note when there's a new post — each one has a one-click
                unsubscribe link, and the same toggle lives on{" "}
                <a className="ilink" href="/account">
                  your account page
                </a>
                .</li>
            </ul>
            <p>There's no way to turn off reply notifications short of deleting your account — they're
              part of what commenting means here.</p>
            <p>These emails are sent from Kartikay’s Gmail account, so Google handles your email address
              to deliver them.</p>

            <h2>Deleting your account</h2>
            <p>
              <a className="ilink" href="/account">
                Your account page
              </a>{" "}
              has a "Delete account" button, which asks for a fresh 6-digit code before anything
              happens. Deleting removes your account, your sessions, and your comments. A comment
              that Kartikay replied to stays up as "comment deleted" so the reply still makes sense,
              with nothing of yours left in it — no text, no handle. Signing up again afterwards starts
              a brand-new account.
            </p>

            <h2>What's measured</h2>
            <p>Three services help Kartikay see how the site is doing. None of them sets a cookie or
              follows you to other sites.</p>
            <ul>
              <li>Umami counts page views. For each view it records the page, the site that sent you
                there, your browser, operating system, device type and screen size, and the country
                and city your IP address points to. The IP address is used for that lookup and not
                kept. Views on the same day count as one visitor through a code that changes every
                day, so nothing links your visits across days or to your account. It also counts when
                someone uses a share button and when someone reaches the end of a post.</li>
              <li>Vercel Speed Insights measures how quickly pages load and respond, with nothing tied
                to you.</li>
              <li>Sentry receives a report when something on the site breaks, so it can be fixed. If
                you're signed in, the report includes your account's internal id — never your email,
                handle, comment text or IP address.</li>
            </ul>
            <p>These requests go through this site's own address rather than straight to each
              service, so content blockers don't drop them.</p>

            <h2>Questions</h2>
            <p>
              Reach out at{" "}
              <a className="ilink" href={`mailto:${site.email}`}>
                {site.email}
              </a>
              .
            </p>
          </div>
        </article>
      </main>
      <Footer />
    </div>
  );
}
