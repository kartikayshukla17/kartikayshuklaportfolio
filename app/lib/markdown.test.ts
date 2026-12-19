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

test("a demo block with a known name becomes an empty demo slot", () => {
  const { html } = renderMarkdown("Before.\n\n```demo\nchunking\n```\n\nAfter.");
  assert.equal(html, '<p>Before.</p>\n<div data-demo="chunking"></div>\n<p>After.</p>');
});

test("a demo block with an unknown name stays a code block", () => {
  const { html } = renderMarkdown("```demo\nchunkin\n```");
  assert.equal(html, '<pre><code class="language-demo">chunkin\n</code></pre>');
});

test("a demo slot can't be written as raw HTML", () => {
  const { html } = renderMarkdown('<div data-demo="chunking"></div>');
  assert.equal(html, "<p>&#x3C;div data-demo=\"chunking\">&#x3C;/div></p>");
});

test("a demo block adds nothing to the reading time", () => {
  const words = Array.from({ length: 230 }, () => "word").join(" ");
  assert.equal(renderMarkdown(`${words}\n\n\`\`\`demo\nchunking\n\`\`\``).readingMinutes, renderMarkdown(words).readingMinutes);
});

test("renders a thematic break", () => {
  const { html } = renderMarkdown("---");
  assert.equal(html, "<hr>");
});

const HOST = "abc123.public.blob.vercel-storage.com";
const ID = "0b9f6a52-4c1e-4f0e-9d0a-7f3c2d1e8a11";
const PIC = `https://${HOST}/posts/${ID}/1200x800-aB3dE5gH7k.webp`;

test("an image alone in its paragraph becomes a figure with size and lazy loading", () => {
  const { html } = renderMarkdown(`![A cat](${PIC})`, { imageHost: HOST });
  assert.equal(
    html,
    `<figure><img src="${PIC}" alt="A cat" width="1200" height="800" loading="lazy" decoding="async"></figure>`,
  );
});

test("a figure has a figcaption only when the image has a title", () => {
  const { html } = renderMarkdown(`![A cat](${PIC} "Mochi, asleep")`, { imageHost: HOST });
  assert.equal(
    html,
    `<figure><img src="${PIC}" alt="A cat" width="1200" height="800" loading="lazy" decoding="async"><figcaption>Mochi, asleep</figcaption></figure>`,
  );
});

test("a caption is text, not markup", () => {
  const { html } = renderMarkdown(`![A cat](${PIC} "<b>hi</b>")`, { imageHost: HOST });
  assert.ok(html.endsWith("<figcaption>&#x3C;b>hi&#x3C;/b></figcaption></figure>"), html);
});

test("an image that shares its paragraph stays inline", () => {
  const { html } = renderMarkdown(`See ![A cat](${PIC}) here`, { imageHost: HOST });
  assert.equal(
    html,
    `<p>See <img src="${PIC}" alt="A cat" width="1200" height="800" loading="lazy" decoding="async"> here</p>`,
  );
});

test("an image whose src is off the blob host loses its src", () => {
  const { html } = renderMarkdown("![A cat](https://evil.example/posts/x/1200x800-aB3dE5gH7k.webp)", { imageHost: HOST });
  assert.equal(html, '<figure><img alt="A cat" loading="lazy" decoding="async"></figure>');
});

test("with no blob host configured, every image src is stripped", () => {
  const { html } = renderMarkdown(`![A cat](${PIC})`);
  assert.equal(html, '<figure><img alt="A cat" loading="lazy" decoding="async"></figure>');
});

test("an http image on the blob host is off-host too", () => {
  const { html } = renderMarkdown(`![A cat](http://${HOST}/posts/${ID}/1200x800-aB3dE5gH7k.webp)`, { imageHost: HOST });
  assert.equal(html, '<figure><img alt="A cat" loading="lazy" decoding="async"></figure>');
});

test("a blob image whose path has no size gets no width or height", () => {
  const { html } = renderMarkdown(`![A cat](https://${HOST}/other/cat.webp)`, { imageHost: HOST });
  assert.equal(html, `<figure><img src="https://${HOST}/other/cat.webp" alt="A cat" loading="lazy" decoding="async"></figure>`);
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
