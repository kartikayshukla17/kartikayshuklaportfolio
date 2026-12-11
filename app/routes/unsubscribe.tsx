import { eq } from "drizzle-orm";
import { useFetcher, useLoaderData } from "react-router";
import type { Route } from "./+types/unsubscribe";
import { BackLink } from "~/components/BackLink";
import { Footer } from "~/components/Footer";
import { Masthead } from "~/components/Masthead";
import { PrimaryButton } from "~/components/PrimaryButton";
import { getDb } from "~/db/client";
import { focusOnMount } from "~/lib/focusOnMount";
import { user } from "~/db/schema";
import { verifyUnsubscribeToken } from "~/lib/subscribers";

/** This page's URL carries a signed token: links out of it must not send it on as the referrer. */
export const meta: Route.MetaFunction = () => [{ name: "referrer", content: "no-referrer" }];

export async function loader({ request }: Route.LoaderArgs) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const secret = process.env.BETTER_AUTH_SECRET;
  const userId = secret ? verifyUnsubscribeToken(token, secret) : null;
  if (!userId) return { valid: false as const };

  const db = getDb();
  const [row] = await db.select({ wantsNewPosts: user.wantsNewPosts }).from(user).where(eq(user.id, userId));
  if (!row) return { valid: false as const };

  return { valid: true as const, alreadyUnsubscribed: !row.wantsNewPosts, token };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const token = String(form.get("token") ?? "");
  const secret = process.env.BETTER_AUTH_SECRET;
  const userId = secret ? verifyUnsubscribeToken(token, secret) : null;
  if (!userId) return { ok: false as const };

  await getDb().update(user).set({ wantsNewPosts: false }).where(eq(user.id, userId));
  return { ok: true as const };
}

/** Reached from the one-click link in a new-post email — works without signing in: the token
 * alone (app/lib/subscribers.ts) identifies the subscriber. A click on the page itself, not the
 * bare link, actually turns the toggle off, so an email client's own link-prefetching can't. */
export default function Unsubscribe() {
  const data = useLoaderData<typeof loader>();

  return (
    <div className="page">
      <Masthead home={false} />
      <main id="top">
        <article className="post">
          <BackLink fallback={{ href: "/blog", label: "All posts" }} />
          <h1 className="post__title">Unsubscribe</h1>
          <div className="prose post__body">
            {!data.valid ? (
              <p>That link isn’t valid, or has already been used.</p>
            ) : data.alreadyUnsubscribed ? (
              <p>You’re already unsubscribed from new-post emails.</p>
            ) : (
              <UnsubscribeForm token={data.token} />
            )}
          </div>
          <p className="auth__privacy">
            <a className="ilink" href="/privacy">
              Privacy
            </a>
          </p>
        </article>
      </main>
      <Footer />
    </div>
  );
}

function UnsubscribeForm({ token }: { token: string }) {
  const fetcher = useFetcher<{ ok: boolean }>();

  if (fetcher.data?.ok) {
    return (
      <p tabIndex={-1} ref={focusOnMount}>
        You’re unsubscribed. You won’t get new-post emails anymore.
      </p>
    );
  }

  return (
    <fetcher.Form method="post">
      <input type="hidden" name="token" value={token} />
      <p>Stop getting an email when there’s a new post?</p>
      <PrimaryButton type="submit" disabled={fetcher.state !== "idle"} busy={fetcher.state !== "idle"}>
        {fetcher.state !== "idle" ? "Unsubscribing…" : "Unsubscribe"}
      </PrimaryButton>
    </fetcher.Form>
  );
}
