import { Marked, type Tokens } from 'marked';

export interface MarkdownHeading {
  id: string;
  text: string;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const slugifyHeading = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'section';

/** Only web, mail and in-page links survive; anything else (javascript:, data:) becomes plain text. */
const SAFE_HREF = /^(https?:\/\/|mailto:|#|\/(?!\/))/i;

/** Unique ids in document order (`what-we-collect`, `what-we-collect-2`). */
function idFactory() {
  const seen = new Map<string, number>();
  return (text: string) => {
    const base = slugifyHeading(text);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };
}

/**
 * Renders trusted Markdown safely to HTML: raw HTML is dropped, images become alt text,
 * unsafe link schemes become plain text, and h2 headings are collected for "On this page".
 */
export function renderSafeMarkdown(
  markdown: string,
  { headingOffset = 0 }: { headingOffset?: number } = {},
): { html: string; headings: MarkdownHeading[] } {
  const headings: MarkdownHeading[] = [];
  const nextId = idFactory();
  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
    renderer: {
      html: () => '',
      image: (t: Tokens.Image) => escapeHtml(t.text),
      link(t: Tokens.Link) {
        const inner = this.parser.parseInline(t.tokens);
        if (!SAFE_HREF.test(t.href.trim())) return inner;
        const external = /^https?:/i.test(t.href);
        const rel = external ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${escapeHtml(t.href)}"${rel}>${inner}</a>`;
      },
      heading(t: Tokens.Heading) {
        const inner = this.parser.parseInline(t.tokens);
        const level = Math.min(Math.max(t.depth + headingOffset, 2), 6);
        const id = nextId(t.text);
        if (level === 2) headings.push({ id, text: t.text });
        return `<h${level} id="${id}">${inner}</h${level}>\n`;
      },
    },
  });
  const rawHtml = marked.parse(markdown, { async: false });
  const html = rawHtml.replace(
    /<table>([\s\S]*?)<\/table>/g,
    '<div class="table-wrap"><table>$1</table></div>',
  );
  return { html, headings };
}
