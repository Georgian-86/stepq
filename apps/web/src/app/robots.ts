import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/content/blog';
import { PREVIEW_MODE } from '@/lib/preview';

export default function robots(): MetadataRoute.Robots {
  if (PREVIEW_MODE) {
    return {
      rules: { userAgent: '*', disallow: '/' },
    };
  }

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/api/', '/confirm', '/join', '/u/', '/in-app/'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
