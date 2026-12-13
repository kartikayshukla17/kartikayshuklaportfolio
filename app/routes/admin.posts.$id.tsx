import { data } from "react-router";
import type { Route } from "./+types/admin.posts.$id";
import { Footer } from "~/components/Footer";
import { Masthead } from "~/components/Masthead";
import { PostEditor } from "~/components/PostEditor";
import { blobStoreHost } from "~/lib/auth";
import { adminHeaders, adminMethodNotAllowed, adminNotFound, requireAdmin } from "~/lib/admin.server";
import { getEngagementCounts, getLiveCopy, getPostForAdmin } from "~/lib/posts.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdmin(request);
  const post = await getPostForAdmin(params.id);
  if (!post) throw adminNotFound();
  // Only a draft can be deleted, and the delete dialog names what goes with it.
  const counts = post.status === "draft" ? await getEngagementCounts(post.slug) : { likes: 0, comments: 0 };
  // The live copy, so the editor can tell when the working copy differs from it.
  const live = post.status === "published" ? await getLiveCopy(post.id) : null;
  return data(
    {
      id: post.id,
      live,
      draft: post.draft,
      draftVersion: post.draftVersion,
      status: post.status === "published" ? ("published" as const) : ("draft" as const),
      slugLocked: post.firstPublishedAt !== null,
      liveDate: post.firstPublishedAt !== null ? post.date : null,
      counts,
      imageHost: blobStoreHost(process.env.BLOB_READ_WRITE_TOKEN),
    },
    { headers: adminHeaders },
  );
}

// No action: a POST here is a 405 for the admin and the usual 404 for anyone else.
export function action({ request }: Route.ActionArgs) {
  return adminMethodNotAllowed(request);
}

export function headers() {
  return adminHeaders;
}

export function meta() {
  return [{ title: "Edit post" }, { name: "robots", content: "noindex" }];
}

export default function EditPost({ loaderData: post }: Route.ComponentProps) {
  return (
    <div className="page page--wide">
      <Masthead home={false} />
      <main id="top">
        {/* Keyed by id only, so switching posts remounts the editor; Reload (a fresh load) always starts the editor from the server's copy. */}
        <PostEditor
          key={post.id}
          postId={post.id}
          initial={post.draft}
          draftVersion={post.draftVersion}
          status={post.status}
          slugLocked={post.slugLocked}
          counts={post.counts}
          live={post.live}
          liveDate={post.liveDate}
          imageHost={post.imageHost}
        />
      </main>
      <Footer />
    </div>
  );
}
