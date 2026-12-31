import { describe, expect, it } from 'vitest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { BLOG_POSTS, getBlogPost } from '@/content/blog';
import { renderSafeMarkdown } from '@/lib/markdown';

describe('StepQ blog and SEO/GEO endpoints', () => {
  it('resolves all published blog posts with unique slugs, FAQs, and zero AI long dashes', () => {
    const slugs = new Set(BLOG_POSTS.map((p) => p.slug));
    expect(slugs.size).toBe(BLOG_POSTS.length);
    for (const slug of [
      'count-steps-without-smartwatch-india',
      'walk-and-earn-apps-india',
      '10000-steps-a-day-india-guide',
      'morning-walk-vs-walking-after-dinner-shatapavali',
      'walking-clubs-in-mumbai-step-challenges',
      'japanese-walking-vs-6-6-6-walking-rule-india',
      'tai-chi-walking-vs-running-weight-loss-india',
      'walking-clubs-india-mumbai-bengaluru-delhi',
      'steps-to-km-calories-guide-india',
    ]) {
      const post = getBlogPost(slug);
      expect(post).toBeDefined();
      expect(post?.faqs.length).toBeGreaterThanOrEqual(3);
      expect(post?.title).not.toMatch(/[—–]/);
      expect(post?.seoTitle).not.toMatch(/[—–]/);
      expect(post?.description).not.toMatch(/[—–]/);
      expect(post?.bodyMarkdown).not.toMatch(/[—–]/);
      for (const faq of post?.faqs ?? []) {
        expect(faq.question).not.toMatch(/[—–]/);
        expect(faq.answer).not.toMatch(/[—–]/);
      }
    }
  });

  it('renders blog headings, wraps tables for mobile scroll, and drops unsafe scripts', () => {
    const { html, headings } = renderSafeMarkdown(
      '## First section\n\nBody text <script>alert(1)</script>\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n### Sub\n\n[Join](/#waitlist)',
    );
    expect(html).toContain('<h2 id="first-section">First section</h2>');
    expect(html).toContain('<h3 id="sub">Sub</h3>');
    expect(html).toContain('<div class="table-wrap"><table>');
    expect(html).toContain('<a href="/#waitlist">Join</a>');
    expect(html).not.toMatch(/<script/i);
    expect(headings).toEqual([{ id: 'first-section', text: 'First section' }]);
  });

  it('includes /blog and all blog article URLs in sitemap.xml and exposes sitemap in robots.txt', () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.endsWith('/blog'))).toBe(true);
    for (const post of BLOG_POSTS) {
      expect(urls.some((u) => u.endsWith(`/blog/${post.slug}`))).toBe(true);
    }

    const robotsConfig = robots();
    expect(robotsConfig.sitemap).toMatch(/\/sitemap\.xml$/);
  });
});
