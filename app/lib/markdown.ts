import type { Element, ElementContent, Root as HastRoot } from "hast";
import type { Root as MdastRoot } from "mdast";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { DEMO_NAMES, isDemoName } from "./demos.ts";
import { readingTime } from "./posts.ts";
import { imageSizeFromUrl, isOnHost } from "./uploads.ts";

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

/**
 * Demos. A fenced block whose language is `demo` and whose body is a known demo name becomes an
 * empty `<div data-demo="name">`, which the post page fills with the demo. Any other body stays a
 * code block, so a misspelt name is visible rather than silently dropped.
 */
function remarkDemos() {
  return (tree: MdastRoot) => {
    visit(tree, "code", (node, index, parent) => {
      const name = node.value.trim();
      if (node.lang !== "demo" || !isDemoName(name) || !parent || index === undefined) return;
      // An empty paragraph renamed to a div: remark-rehype honours hName/hProperties on any node.
      parent.children[index] = { type: "paragraph", children: [], data: { hName: "div", hProperties: { dataDemo: name } } };
    });
  };
}

const schema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "figure", "figcaption"],
  attributes: {
    ...defaultSchema.attributes,
    img: [...(defaultSchema.attributes?.img ?? []), "width", "height", "loading", "decoding"],
    // Only the registered names survive, so a slot can't be pointed at anything else.
    div: [...(defaultSchema.attributes?.div ?? []), ["dataDemo", ...DEMO_NAMES] as [string, ...string[]]],
  },
  protocols: { ...defaultSchema.protocols, href: ["http", "https", "mailto"] },
};

function isBlank(node: ElementContent): boolean {
  return node.type === "text" && node.value.trim() === "";
}

/**
 * Pictures. Every `img` loses its `src` unless it is on the Blob store's host; one that is gets
 * `width`/`height` from its path (so the page doesn't jump while it loads) and lazy loading. An
 * image alone in its paragraph becomes a `figure`, its Markdown title the `figcaption`.
 */
function rehypeFigures(options: { imageHost: string | null }) {
  return (tree: HastRoot) => {
    visit(tree, "element", (node) => {
      if (node.tagName === "img") {
        const props = node.properties;
        const src = typeof props.src === "string" ? props.src : "";
        if (isOnHost(src, options.imageHost)) {
          const size = imageSizeFromUrl(src);
          if (size) {
            props.width = size.width;
            props.height = size.height;
          }
        } else {
          delete props.src;
        }
        props.loading = "lazy";
        props.decoding = "async";
        return;
      }
      if (node.tagName !== "p") return;
      const content = node.children.filter((c) => !isBlank(c));
      const [only] = content;
      if (content.length !== 1 || only.type !== "element" || only.tagName !== "img") return;
      const title = only.properties.title;
      delete only.properties.title; // the caption says it; a hover tooltip would repeat it
      const figure = node as Element;
      figure.tagName = "figure";
      figure.children = [only];
      if (typeof title === "string" && title !== "") {
        figure.children.push({ type: "element", tagName: "figcaption", properties: {}, children: [{ type: "text", value: title }] });
      }
    });
  };
}

const toMdast = unified().use(remarkParse).use(remarkEscapeHtml).use(remarkDemos);

export type RenderedMarkdown = { html: string; readingMinutes: number };

/**
 * `imageHost` is the Blob store's public host (blobStoreHost in auth.ts); passed in so this file
 * stays free of env. Without one, no image keeps its `src`.
 */
export function renderMarkdown(markdown: string, options: { imageHost?: string | null } = {}): RenderedMarkdown {
  const toHtml = unified()
    .use(remarkRehype)
    .use(rehypeFigures, { imageHost: options.imageHost ?? null })
    .use(rehypeSanitize, schema)
    .use(rehypeStringify);
  const mdast = toMdast.runSync(toMdast.parse(markdown)) as MdastRoot;
  // Over the Markdown's text nodes, so code blocks and URLs aren't counted as words.
  let text = "";
  visit(mdast, "text", (node) => {
    text += `${node.value} `;
  });
  const hast = toHtml.runSync(mdast);
  return { html: toHtml.stringify(hast as HastRoot), readingMinutes: readingTime(text) };
}
