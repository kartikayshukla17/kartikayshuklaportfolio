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
 * HTML (not inside a paragraph) gets a paragraph of its own so it doesn't sit bare between blocks.
 */
function remarkEscapeHtml() {
  return (tree: MdastRoot) => {
    visit(tree, "html", (node, index, parent) => {
      const text = { type: "text" as const, value: node.value };
      if (parent && index !== undefined && parent.type !== "paragraph") {
        parent.children[index] = { type: "paragraph", children: [text] };
      } else {
        Object.assign(node, text);
        (node as { type: string }).type = "text";
      }
    });
  };
}

const schema = {
  ...defaultSchema,
  protocols: { ...defaultSchema.protocols, href: ["http", "https", "mailto"] },
};

const processor = unified()
  .use(remarkParse)
  .use(remarkEscapeHtml)
  .use(remarkRehype)
  .use(rehypeSanitize, schema)
  .use(rehypeStringify);

export type RenderedMarkdown = { html: string; readingMinutes: number };

export function renderMarkdown(markdown: string): RenderedMarkdown {
  const tree = processor.runSync(processor.parse(markdown)) as HastRoot;
  let text = "";
  visit(tree, "text", (node) => {
    text += `${node.value} `;
  });
  return { html: processor.stringify(tree), readingMinutes: readingTime(text) };
}
