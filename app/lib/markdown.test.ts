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

test("raw HTML inside a heading stays inline as text", () => {
  const { html } = renderMarkdown("## Hello <b>x</b>");
  assert.equal(html, "<h2>Hello &#x3C;b>x&#x3C;/b></h2>");
});

test("raw HTML inside emphasis stays inline as text", () => {
  const { html } = renderMarkdown("*a <b>b</b>*");
  assert.equal(html, "<p><em>a &#x3C;b>b&#x3C;/b></em></p>");
});

test("a block of raw HTML inside a block quote or list item gets its own paragraph", () => {
  assert.equal(renderMarkdown("> <div>x</div>").html, "<blockquote>\n<p>&#x3C;div>x&#x3C;/div></p>\n</blockquote>");
  assert.equal(renderMarkdown("- <div>x</div>").html, "<ul>\n<li>&#x3C;div>x&#x3C;/div></li>\n</ul>");
});

test("reading time doesn't count the contents of code blocks", () => {
  const code = "```\n" + "word ".repeat(400) + "\n```";
  assert.equal(renderMarkdown(`Intro.\n\n${code}`).readingMinutes, 1);
});
