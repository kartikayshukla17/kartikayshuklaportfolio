import { useState } from "react";
import { data } from "react-router";
import type { Route } from "./+types/admin.posts._index";
import { Footer } from "~/components/Footer";
import { Masthead } from "~/components/Masthead";
import { PrimaryButton } from "~/components/PrimaryButton";
import { adminHeaders, adminMethodNotAllowed, requireAdmin } from "~/lib/admin.server";
import { formatPostDate } from "~/lib/posts";
import { listPostsForAdmin } from "~/lib/posts.server";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  const rows = await listPostsForAdmin();
  return data(
    rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() })),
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
  return [{ title: "Your posts" }, { name: "robots", content: "noindex" }];
}

type Filter = "all" | "draft" | "published";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "draft", label: "Drafts" },
  { id: "published", label: "Published" },
];

function statusLabel(row: { status: string; hasChanges: boolean }) {
  if (row.status !== "published") return "Draft";
  return row.hasChanges ? "Published · unpublished changes" : "Published";
}

const edited = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export default function AdminPosts({ loaderData: rows }: Route.ComponentProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const shown = rows.filter((r) => filter === "all" || r.status === filter);

  return (
    <div className="page">
      <Masthead home={false} />
      <main id="top">
        <section className="admin-list" aria-labelledby="admin-posts-h">
          <div className="admin-list__head">
            <h1 id="admin-posts-h" className="label">
              Your posts
            </h1>
            <form method="post" action="/admin/posts/new">
              <PrimaryButton type="submit">New post</PrimaryButton>
            </form>
          </div>
          <div className="admin-filter" role="group" aria-label="Filter posts">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className="admin-filter__btn"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="post__meta">Nothing here yet.</p>
          ) : (
            <ul className="index">
              {shown.map((row) => (
                <li key={row.id}>
                  <a className="index__row admin-list__row" href={`/admin/posts/${row.id}`}>
                    <span className="index__name">{row.title}</span>
                    <span className="index__meta">
                      {statusLabel(row)}
                      {row.date ? ` · ${formatPostDate(row.date)}` : ""} · edited {edited.format(new Date(row.updatedAt))} UTC
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
