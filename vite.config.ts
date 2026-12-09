import mdx from "@mdx-js/rollup";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";
import remarkFrontmatter from "remark-frontmatter";
import remarkMdxFrontmatter from "remark-mdx-frontmatter";
import { remarkReadingTime } from "./app/lib/remarkReadingTime.ts";

export default defineConfig({
  plugins: [
    {
      enforce: "pre",
      ...mdx({
        // frontmatter tags the leading --- block as a `yaml` node; readingTime appends a
        // computed field to it; mdxFrontmatter parses the (now augmented) block as YAML,
        // exports it as `frontmatter`, and removes it from the rendered tree.
        remarkPlugins: [remarkFrontmatter, remarkReadingTime, remarkMdxFrontmatter],
      }),
    },
    reactRouter(),
  ],
  resolve: {
    tsconfigPaths: true,
  },
});
