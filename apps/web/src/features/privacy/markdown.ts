import { renderSafeMarkdown, type MarkdownHeading } from '@/lib/markdown';

export type PolicyHeading = MarkdownHeading;

/**
 * Renders the client's Markdown policy to HTML. Page title is the h1, so policy headings
 * shift down by one level (`#` → `h2`).
 */
export function renderPolicy(markdown: string): { html: string; headings: PolicyHeading[] } {
  return renderSafeMarkdown(markdown, { headingOffset: 1 });
}
