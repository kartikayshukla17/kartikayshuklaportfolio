import type { Root as HastRoot } from "hast";
import type { Root as MdastRoot } from "mdast";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { readingTime } from "./posts.ts";

/**
 * Markdown in a post body → the HTML readers get. One function for the editor's live preview
 * (browser) and for publishing (server), so the two can't drift; nothing Node-only in here.
 * CommonMark only, raw HTML is shown as text, and the output is sanitized as a second layer.
 */

/**
 * Raw HTML in a post is text: `<script>` appears on the page as literal characters. A block of
 * HTML (directly in the document, a block quote or a list item) gets a paragraph of its own so it
 * doesn't sit bare between blocks; inline HTML (in a paragraph, heading, emphasis, link) just
 * becomes text where it stands.
 */
function remarkEscapeHtml() {
  return (tree: MdastRoot) => {
    visit(tree, "html", (node, index, parent) => {
      const text = { type: "text" as const, value: node.value };
      if (parent && index !== undefined && (parent.type === "root" || parent.type === "blockquote" || parent.type === "listItem")) {
        parent.children[index] = { type: "paragraph", children: [text] };
      } else {
        (node as { type: string }).type = "text";
      }
    });
  };
}

const schema = {
  ...defaultSchema,
  protocols: { ...defaultSchema.protocols, href: ["http", "https", "mailto"] },
};

const toMdast = unified().use(remarkParse).use(remarkEscapeHtml);
const toHtml = unified().use(remarkRehype).use(rehypeSanitize, schema).use(rehypeStringify);

export type RenderedMarkdown = { html: string; readingMinutes: number };

export function renderMarkdown(markdown: string): RenderedMarkdown {
  const mdast = toMdast.runSync(toMdast.parse(markdown)) as MdastRoot;
  // Over the Markdown's text nodes, so code blocks and URLs aren't counted as words.
  let text = "";
  visit(mdast, "text", (node) => {
    text += `${node.value} `;
  });
  const hast = toHtml.runSync(mdast);
  return { html: toHtml.stringify(hast as HastRoot), readingMinutes: readingTime(text) };
}
