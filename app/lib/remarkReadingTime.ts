import { visit } from "unist-util-visit";
import { readingTime } from "./posts.ts";

/**
 * Runs between remark-frontmatter (which tags the leading --- block as a `yaml` node, as raw
 * text) and remark-mdx-frontmatter (which parses that node's text as YAML and exports it as
 * `frontmatter`, then removes the node). Appending a line to the yaml node's raw value is how
 * this rides along in that same export, instead of a second glob import of the file to read its
 * body as plain text (importing the same .mdx file twice broke the SSR bundle: Rollup deduped
 * the two modules' generated names and the raw-text copy ended up shadowing the compiled one).
 */
export function remarkReadingTime() {
  return (tree: any) => {
    const yamlNode = tree.children.find((node: any) => node.type === "yaml");
    if (!yamlNode) return;

    let text = "";
    visit(tree, "text", (node: any) => {
      text += `${node.value} `;
    });

    yamlNode.value += `\nreadingMinutes: ${readingTime(text)}`;
  };
}
