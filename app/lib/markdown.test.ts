import { test } from "node:test";
import assert from "node:assert/strict";
import { renderMarkdown } from "./markdown.ts";

test("renders headings, paragraphs and emphasis", () => {
  const { html } = renderMarkdown("## A heading\n\nSome *emphasis* and **strong** text.");
  assert.equal(html, "<h2>A heading</h2>\n<p>Some <em>emphasis</em> and <strong>strong</strong> text.</p>");
});

test("renders links, lists and block quotes", () => {
  const { html } = renderMarkdown("[a link](https://example.com)\n\n- one\n- two\n\n> quoted");
  assert.equal(
    html,
    '<p><a href="https://example.com">a link</a></p>\n<ul>\n<li>one</li>\n<li>two</li>\n</ul>\n<blockquote>\n<p>quoted</p>\n</blockquote>',
  );
});

test("renders inline code and fenced code with its language class", () => {
  const { html } = renderMarkdown("Run `ls`.\n\n```sh\nls -la\n```");
  assert.equal(html, '<p>Run <code>ls</code>.</p>\n<pre><code class="language-sh">ls -la\n</code></pre>');
});

test("renders an image with its alt text, and a thematic break", () => {
  const { html } = renderMarkdown("![A cat](https://example.com/cat.jpg)\n\n---");
  assert.equal(html, '<p><img src="https://example.com/cat.jpg" alt="A cat"></p>\n<hr>');
});

test("raw HTML is shown as text, not run", () => {
  const { html } = renderMarkdown("Before <b>bold</b> after\n\n<script>alert(1)</script>");
  assert.equal(
    html,
    "<p>Before &#x3C;b>bold&#x3C;/b> after</p>\n<p>&#x3C;script>alert(1)&#x3C;/script></p>",
  );
});

test("a javascript: link loses its href", () => {
  const { html } = renderMarkdown("[click](javascript:alert(1))");
  assert.equal(html, "<p><a>click</a></p>");
});

test("mailto and relative links survive", () => {
  const { html } = renderMarkdown("[mail](mailto:a@b.co) and [home](/blog)");
  assert.equal(html, '<p><a href="mailto:a@b.co">mail</a> and <a href="/blog">home</a></p>');
});

test("reading time counts the words a reader sees, at 200 a minute", () => {
  assert.equal(renderMarkdown("word ".repeat(450)).readingMinutes, 3);
  assert.equal(renderMarkdown("").readingMinutes, 1);
});

test("reading time ignores Markdown syntax", () => {
  // 200 words, each wrapped in emphasis markers: still one minute, not two.
  assert.equal(renderMarkdown("*word* ".repeat(200)).readingMinutes, 1);
});
