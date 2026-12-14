/**
 * The link-preview tags (Open Graph, X card) every public page sends, so LinkedIn, WhatsApp and X
 * build the same card from the same tags. All URLs are absolute on `site`: scrapers ignore a
 * relative image and re-fetch whatever og:url names, so it must be the address that serves the page,
 * not one that redirects.
 *
 * A page without its own image gets the site card, /portfolio-card.jpg. Without any og:image a scraper picks
 * a picture off the page itself, which is why previews looked random. The size is declared because
 * WhatsApp and LinkedIn only show the large preview when they know it up front.
 */
export const SITE_NAME = "Kartikay Shukla";
const CARD = { path: "/portfolio-card.jpg", alt: "Kartikay Shukla, full-stack developer: the top of his portfolio" };
// The site card and every cover (cropped in the editor) are 1200×630.
const WIDTH = "1200";
const HEIGHT = "630";

export function shareTags({ site, path, image }: { site: string; path: string; image?: { url: string; alt: string } }) {
  const src = image?.url ?? `${site}${CARD.path}`;
  const alt = image ? image.alt : CARD.alt;
  return [
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:url", content: `${site}${path}` },
    { property: "og:image", content: src },
    { property: "og:image:width", content: WIDTH },
    { property: "og:image:height", content: HEIGHT },
    ...(alt ? [{ property: "og:image:alt", content: alt }, { name: "twitter:image:alt", content: alt }] : []),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: src },
  ];
}
