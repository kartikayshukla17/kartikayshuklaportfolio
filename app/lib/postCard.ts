/**
 * The address of a post's generated share card: the picture LinkedIn, WhatsApp and X show when a
 * post has no cover. Scrapers cache a picture by its URL for weeks, so the URL carries a version
 * taken from everything printed on the card: edit the title and the next share fetches a new card.
 */
export type PostCardText = { slug: string; title: string; description: string; authorName: string };

export function postCardPath(post: PostCardText): string {
  return `/blog/${post.slug}/card.png?v=${version([post.title, post.description, post.authorName].join("\u0000"))}`;
}

// FNV-1a, 32-bit: short, stable across runs, and enough to tell one card's text from the next.
function version(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
