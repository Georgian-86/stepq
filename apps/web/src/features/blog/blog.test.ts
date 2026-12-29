import { describe, expect, it } from 'vitest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { BLOG_POSTS, getBlogPost } from '@/content/blog';
import { renderSafeMarkdown } from '@/lib/markdown';

describe('StepQ blog and SEO/GEO endpoints', () => {
  it('resolves Blog #1 and enforces unique slugs and non-empty FAQs', () => {
    const slugs = new Set(BLOG_POSTS.map((p) => p.slug));
    expect(slugs.size).toBe(BLOG_POSTS.length);
    const post = getBlogPost('count-steps-without-smartwatch-india');
    expect(post).toBeDefined();
    expect(post?.faqs.length).toBeGreaterThanOrEqual(3);
  });

  it('renders blog headings without shifting h2 down and drops unsafe scripts', () => {
    const { html, headings } = renderSafeMarkdown(
      '## First section\n\nBody text <script>alert(1)</script>\n\n### Sub\n\n[Join](/#waitlist)',
    );
    expect(html).toContain('<h2 id="first-section">First section</h2>');
    expect(html).toContain('<h3 id="sub">Sub</h3>');
    expect(html).toContain('<a href="/#waitlist">Join</a>');
    expect(html).not.toMatch(/<script/i);
    expect(headings).toEqual([{ id: 'first-section', text: 'First section' }]);
  });

  it('includes /blog and blog article URLs in sitemap.xml and exposes sitemap in robots.txt', () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.endsWith('/blog'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/blog/count-steps-without-smartwatch-india'))).toBe(true);

    const robotsConfig = robots();
    expect(robotsConfig.sitemap).toMatch(/\/sitemap\.xml$/);
  });
});
