import { data } from "react-router";
import type { Route } from "./+types/admin.posts.$id";
import { Footer } from "~/components/Footer";
import { Masthead } from "~/components/Masthead";
import { PostEditor } from "~/components/PostEditor";
import { adminHeaders, adminNotFound, requireAdmin } from "~/lib/admin.server";
import { getEngagementCounts, getPostForAdmin } from "~/lib/posts.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdmin(request);
  const post = await getPostForAdmin(params.id);
  if (!post) throw adminNotFound();
  // Only a draft can be deleted, and the delete dialog names what goes with it.
  const counts = post.status === "draft" ? await getEngagementCounts(post.slug) : { likes: 0, comments: 0 };
  return data(
    {
      id: post.id,
      draft: post.draft,
      draftVersion: post.draftVersion,
      status: post.status === "published" ? ("published" as const) : ("draft" as const),
      slugLocked: post.firstPublishedAt !== null,
      counts,
    },
    { headers: adminHeaders },
  );
}

export function headers() {
  return adminHeaders;
}

export function meta() {
  return [{ title: "Edit post" }, { name: "robots", content: "noindex" }];
}

export default function EditPost({ loaderData: post }: Route.ComponentProps) {
  return (
    <div className="page">
      <Masthead home={false} />
      <main id="top">
        {/* Keyed by id and version, so Reload (a fresh load) always starts the editor from the server's copy. */}
        <PostEditor
          key={post.id}
          postId={post.id}
          initial={post.draft}
          draftVersion={post.draftVersion}
          status={post.status}
          slugLocked={post.slugLocked}
          counts={post.counts}
        />
      </main>
      <Footer />
    </div>
  );
}
