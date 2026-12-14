import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import type { Route } from "./+types/blog.$slug.card";
import { DEFAULT_AUTHOR_ID } from "~/data/authors";
import { SITE_URL } from "~/data/site";
import { cacheControl } from "~/lib/cacheHeaders";
import { getPublishedPost } from "~/lib/posts.server";
import { isValidSlug } from "~/lib/slug";
// Inlined into the server bundle as data URLs: the card can't fetch them from the site, since a
// preview deployment sits behind Vercel's login. The renderer reads TTF (not WOFF2) and not WebP.
import figtree400 from "~/assets/card/figtree-400.ttf?inline";
import figtree500 from "~/assets/card/figtree-500.ttf?inline";
import kartikayPhoto from "~/assets/card/kartikay.jpg?inline";

/**
 * The share card for a published post without a cover: 1200×630, the size LinkedIn, WhatsApp and X
 * show large. Its URL carries a version of the text on it (postCardPath), so it is cached for a day
 * at the CDN; a draft or unknown slug is a 404 like the post itself.
 */
export async function loader({ params }: Route.LoaderArgs) {
  if (!isValidSlug(params.slug)) throw notFound();
  const post = await getPublishedPost(params.slug);
  if (!post) throw notFound();

  // The colours and type of the site's light theme (app.css :root).
  const ink = "#18191b";
  const ink2 = "#3a3b3e";
  const muted = "#6b6b70";
  const svg = await satori(
    (
      // Satori sizes boxes content-box: 1040×486 plus the padding is the 1200×630 card.
      <div style={{ width: 1040, height: 486, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "72px 80px", background: "#ffffff", fontFamily: "Figtree" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 24, fontWeight: 500, letterSpacing: "0.08em", textTransform: "uppercase", color: muted }}>Writing</span>
          {/* The site's three dots (--dot-1..3) */}
          <div style={{ display: "flex", gap: 14 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ width: 10, height: 10, borderRadius: 5, background: "#d9d9dd" }} />
            ))}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ display: "block", fontSize: 68, fontWeight: 500, lineHeight: 1.15, letterSpacing: "-0.02em", color: ink, lineClamp: 3 }}>{post.title}</div>
          <div style={{ display: "block", fontSize: 32, fontWeight: 400, lineHeight: 1.45, color: ink2, lineClamp: 2 }}>{post.description}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {post.author.id === DEFAULT_AUTHOR_ID && <img src={kartikayPhoto} alt="" width={64} height={64} style={{ borderRadius: 32 }} />}
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 28, fontWeight: 500, color: ink }}>{post.author.name}</span>
            <span style={{ fontSize: 24, fontWeight: 400, color: muted }}>{new URL(SITE_URL).host}</span>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts },
  );
  const png = new Resvg(svg).render().asPng();
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600, s-maxage=86400" },
  });
}

// Satori lays the card out as SVG; resvg draws it as PNG, the format every scraper reads. Not
// @vercel/og, which wraps the same two: its Node build calls require() and fails in an ES module server.
const fonts = [
  { name: "Figtree", data: fromDataUrl(figtree400), weight: 400 as const, style: "normal" as const },
  { name: "Figtree", data: fromDataUrl(figtree500), weight: 500 as const, style: "normal" as const },
];

function fromDataUrl(url: string): ArrayBuffer {
  const bytes = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function notFound() {
  return new Response("Not Found", { status: 404, headers: { "Cache-Control": cacheControl("not-found") } });
}
