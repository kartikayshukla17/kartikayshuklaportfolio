import { data } from "react-router";
import type { Route } from "./+types/admin.posts.$id";
import { Footer } from "~/components/Footer";
import { Masthead } from "~/components/Masthead";
import { PostEditor } from "~/components/PostEditor";
import { adminHeaders, adminNotFound, requireAdmin } from "~/lib/admin.server";
import { getPostForAdmin } from "~/lib/posts.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdmin(request);
  const post = await getPostForAdmin(params.id);
  if (!post) throw adminNotFound();
  return data(
    { id: post.id, draft: post.draft, draftVersion: post.draftVersion, published: post.firstPublishedAt !== null },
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
        <PostEditor key={post.id} postId={post.id} initial={post.draft} draftVersion={post.draftVersion} published={post.published} />
      </main>
      <Footer />
    </div>
  );
}
