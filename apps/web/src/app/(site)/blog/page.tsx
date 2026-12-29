import type { Metadata } from 'next';
import { JsonLd } from '@/components/site/JsonLd';
import { BLOG_POSTS, SITE_URL } from '@/content/blog';
import { BlogIndex } from '@/features/blog/BlogIndex';

export const metadata: Metadata = {
  title: 'Blog — Phone Step Tracking & Walking Guides India',
  description:
    'Practical guides on counting steps without a smartwatch, honest walking reward apps in India, daily step goals, and Mumbai QRuns.',
  alternates: { canonical: '/blog' },
  openGraph: {
    type: 'website',
    url: '/blog',
    title: 'StepQ Blog — Phone Step Tracking & Walking Guides India',
    description:
      'Practical guides on counting steps without a smartwatch, honest walking reward apps in India, and QRuns.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'StepQ Blog — Phone Step Tracking & Walking Guides India',
    description:
      'Practical guides on counting steps without a smartwatch, honest walking reward apps in India, and QRuns.',
  },
};

export default function BlogPage() {
  const collectionSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'StepQ Blog',
    url: `${SITE_URL}/blog`,
    description: metadata.description,
    inLanguage: 'en-IN',
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: BLOG_POSTS.map((post, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${SITE_URL}/blog/${post.slug}`,
        name: post.title,
      })),
    },
  };

  return (
    <>
      <JsonLd data={collectionSchema} />
      <BlogIndex />
    </>
  );
}
