/**
 * Share links for a post. Both open the network's composer with the post already in it.
 *
 * X takes the title as the post's text and appends the URL itself.
 *
 * LinkedIn's documented share link (/sharing/share-offsite/?url=) accepts only a URL and leaves the
 * text box empty, so the composer opened looking blank. /feed/?shareActive=true&text= opens the same
 * composer with the text typed in, and LinkedIn builds the link card from the URL inside it. That
 * one is undocumented: if LinkedIn drops it, switch back to share-offsite.
 */
export function shareLinks(url: string, title: string) {
  return {
    x: `https://x.com/intent/post?${new URLSearchParams({ text: title, url })}`,
    linkedin: `https://www.linkedin.com/feed/?${new URLSearchParams({ shareActive: "true", text: `${title}\n\n${url}` })}`,
  };
}
