import { useEffect, useState } from "react";
import { authClient } from "~/lib/auth-client";

/**
 * "Edit" for the admin, on the reader's post page. Everything happens in the browser after
 * hydration, so the cached HTML is the same for every visitor: with no session nothing is
 * requested and nothing renders; with one, the admin endpoint answers `{ id }` to the admin and a
 * 404 to anyone else, and only the 200 shows the link.
 */
export function EditLink({ slug }: { slug: string }) {
  const { data: session } = authClient.useSession();
  const userId = session?.user.id;
  const [id, setId] = useState<string | null>(null);

  useEffect(() => {
    setId(null);
    if (!userId) return;
    const controller = new AbortController();
    fetch(`/api/admin/posts/by-slug/${encodeURIComponent(slug)}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ id?: unknown }>) : null))
      .then((body) => setId(typeof body?.id === "string" ? body.id : null))
      .catch(() => {});
    return () => controller.abort();
  }, [slug, userId]);

  if (!id) return null;
  return (
    <a className="btn btn--secondary btn--sm" href={`/admin/posts/${id}`}>
      Edit
    </a>
  );
}
