/**
 * Share links for a post. X and LinkedIn open the network's composer with the post already in it;
 * `copy` is the link the Copy button puts on the clipboard. Each is tagged with its source.
 *
 * X takes the title as the post's text and appends the URL itself.
 *
 * LinkedIn's documented share link (/sharing/share-offsite/?url=) accepts only a URL and leaves the
 * text box empty, so the composer opened looking blank. /feed/?shareActive=true&text= opens the same
 * composer with the text typed in, and LinkedIn builds the link card from the URL inside it. That
 * one is undocumented: if LinkedIn drops it, switch back to share-offsite.
 */
export function shareLinks(url: string, title: string) {
  const x = tagged(url, "x");
  const linkedin = tagged(url, "linkedin");
  return {
    x: `https://x.com/intent/post?${new URLSearchParams({ text: title, url: x })}`,
    linkedin: `https://www.linkedin.com/feed/?${new URLSearchParams({ shareActive: "true", text: `${title}\n\n${linkedin}` })}`,
    copy: tagged(url, "copy"),
  };
}

/**
 * The post URL with utm_source naming the button it was shared from. Without it, a visit from
 * LinkedIn's app or a pasted link arrives with no referrer and counts as direct traffic. The page
 * drops the tag from the address bar once the view is counted (Analytics.tsx).
 */
function tagged(url: string, source: "x" | "linkedin" | "copy"): string {
  const parsed = new URL(url);
  parsed.searchParams.set("utm_source", source);
  return parsed.toString();
}
