import katex from 'katex';
import { Marked, Renderer, type Tokens } from 'marked';
import { cellText, type NotebookCell } from './notebook-format';
import { highlightPython } from './notebook-highlight';

export type OutlineHeading = { id: string; title: string };

export function headingId(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '') || 'section'
  );
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// Plain text for the outline and anchor labels: drop Markdown markers and TeX delimiters.
function plainText(markdown: string): string {
  return markdown
    .replace(/\$+([^$]*)\$+/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .trim();
}

function renderMath(tex: string, displayMode: boolean, label: string): string {
  try {
    return katex.renderToString(tex, { displayMode, throwOnError: true, output: 'htmlAndMathml' });
  } catch (error) {
    throw new Error(`${label}: cannot render maths "${tex}": ${(error as Error).message}`);
  }
}

/**
 * Renders every Markdown cell at build time: CommonMark with GitHub tables, `$inline$` and
 * `$$display$$` maths through KaTeX, highlighted Python fences, and linkable headings.
 * Heading ids are unique across the whole notebook and level-2 headings form the outline.
 */
export function renderNotebookMarkdown(
  cells: NotebookCell[],
  label = 'notebook',
): { html: Record<number, string>; headings: OutlineHeading[] } {
  const used = new Set<string>();
  const headings: OutlineHeading[] = [];
  let cellLabel = label;

  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
    extensions: [
      {
        name: 'displayMath',
        level: 'block',
        start: (src) => src.match(/^ {0,3}\$\$/m)?.index,
        tokenizer(src) {
          const match = /^ {0,3}\$\$([\s\S]+?)\$\$[ \t]*(?:\n+|$)/.exec(src);
          if (match) return { type: 'displayMath', raw: match[0], text: match[1].trim() };
        },
        renderer: (token) =>
          `<div class="math-display">${renderMath(token.text, true, cellLabel)}</div>`,
      },
      {
        name: 'inlineMath',
        level: 'inline',
        start: (src) => (src.includes('$') ? src.indexOf('$') : undefined),
        tokenizer(src) {
          // `$x$` but not prices such as "$5 and $10": no space inside either delimiter.
          const match = /^\$(?!\s)((?:\\.|[^\\$\n])+?)(?<!\s)\$(?!\d)/.exec(src);
          if (match) return { type: 'inlineMath', raw: match[0], text: match[1] };
        },
        renderer: (token) => renderMath(token.text, false, cellLabel),
      },
    ],
    renderer: {
      heading({ tokens, depth, text }: Tokens.Heading) {
        const title = plainText(text);
        let id = headingId(title);
        for (let suffix = 2; used.has(id); suffix += 1) id = `${headingId(title)}-${suffix}`;
        used.add(id);
        // Notebooks often start with a level-1 title; the page already has one.
        const level = Math.min(Math.max(depth, 2), 4);
        if (level === 2) headings.push({ id, title });
        const content = this.parser.parseInline(tokens);
        return `<h${level} id="${id}">${content}<a href="#${id}" class="heading-anchor" aria-label="Link to ${escapeHtml(title)}">#</a></h${level}>\n`;
      },
      code({ text, lang }: Tokens.Code) {
        const language = (lang ?? '').trim().split(/\s+/)[0].toLowerCase();
        const body =
          language === 'python' || language === 'py' ? highlightPython(text) : escapeHtml(text);
        return `<pre class="code-source"><code>${body}</code></pre>\n`;
      },
      link({ href, title, tokens }: Tokens.Link) {
        const external = /^https?:\/\//.test(href);
        const attributes = [
          `href="${escapeHtml(href)}"`,
          title ? `title="${escapeHtml(title)}"` : '',
          external ? 'rel="noopener noreferrer" target="_blank"' : '',
        ]
          .filter(Boolean)
          .join(' ');
        return `<a ${attributes}>${this.parser.parseInline(tokens)}</a>`;
      },
      table(token: Tokens.Table) {
        // Let wide tables scroll inside the column instead of the whole page.
        const html = Renderer.prototype.table.call(this, token);
        return `<div class="table-scroll">${html}</div>\n`;
      },
    },
  });

  const html: Record<number, string> = {};
  for (const [index, cell] of cells.entries()) {
    if (cell.cell_type !== 'markdown') continue;
    cellLabel = `${label}, cell ${index + 1}`;
    html[index] = marked.parse(cellText(cell.source), { async: false });
  }
  return { html, headings };
}
