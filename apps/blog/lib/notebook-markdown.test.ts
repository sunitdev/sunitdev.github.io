import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderNotebookMarkdown } from './notebook-markdown';
import type { NotebookCell } from './notebook-format';

function markdown(...sources: string[]): NotebookCell[] {
  return sources.map((source) => ({ cell_type: 'markdown', source, metadata: {} }));
}

test('inline formatting, lists, quotes, links, and code render as HTML', () => {
  const { html } = renderNotebookMarkdown(
    markdown(
      'Some **bold**, *italic*, and `code`.\n\n- one\n- two\n\n> A quote\n\n[Docs](https://docs.python.org/)',
    ),
  );
  assert.match(html[0], /<strong>bold<\/strong>/);
  assert.match(html[0], /<em>italic<\/em>/);
  assert.match(html[0], /<code>code<\/code>/);
  assert.match(html[0], /<ul>\s*<li>one<\/li>/);
  assert.match(html[0], /<blockquote>/);
  assert.match(
    html[0],
    /<a href="https:\/\/docs.python.org\/" rel="noopener noreferrer" target="_blank">Docs<\/a>/,
  );
});

test('inline and display maths render through KaTeX, while prices stay text', () => {
  const { html } = renderNotebookMarkdown(
    markdown(
      'Area $\\pi r^2$ costs $5 and $10.\n\n$$\nP(A \\mid B) = \\frac{P(B \\mid A)P(A)}{P(B)}\n$$',
    ),
  );
  assert.match(html[0], /class="katex"/);
  assert.match(html[0], /<div class="math-display"><span class="katex-display">/);
  assert.match(html[0], /costs \$5 and \$10\./);
  assert.throws(
    () => renderNotebookMarkdown(markdown('$\\frac{1}$'), 'post.ipynb'),
    /post.ipynb, cell 1/,
  );
});

test('headings get unique ids across cells, and level-2 headings form the outline', () => {
  const { html, headings } = renderNotebookMarkdown(
    markdown('# Title\n\n## Why $\\sqrt{n}$ matters', '## Why $\\sqrt{n}$ matters\n\n### Detail'),
  );
  assert.deepEqual(headings, [
    { id: 'title', title: 'Title' },
    { id: 'why-sqrt-n-matters', title: 'Why \\sqrt{n} matters' },
    { id: 'why-sqrt-n-matters-2', title: 'Why \\sqrt{n} matters' },
  ]);
  assert.match(html[0], /<h2 id="why-sqrt-n-matters">Why <span class="katex">/);
  assert.match(html[1], /<h3 id="detail">Detail<a href="#detail"/);
});

test('fenced Python is highlighted and other fences are escaped', () => {
  const { html } = renderNotebookMarkdown(
    markdown('```python\nprint(1)\n```\n\n```\n<b>raw</b>\n```'),
  );
  assert.match(html[0], /hljs-built_in/);
  assert.match(html[0], /&lt;b&gt;raw&lt;\/b&gt;/);
});
