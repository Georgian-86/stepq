import { ImageResponse } from 'next/og';
import { getBlogPost } from '@/content/blog';
import { BRAND, brandFonts, pikoDataUri } from '@/lib/brandImage';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** Per-article social preview card (WhatsApp, LinkedIn, X, Google Discover). */
export default async function BlogPostOgImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getBlogPost(slug);
  const title = post?.seoTitle ?? 'StepQ Walking Guides India';
  const category = post?.category ?? 'StepQ Blog';
  const mood = post?.pikoMood ?? 'cheer';

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        background: BRAND.leaf,
        padding: '64px 72px',
        fontFamily: 'Nunito',
        color: BRAND.ink,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 24, paddingRight: 32 }}>
        <div
          style={{
            display: 'flex',
            alignSelf: 'flex-start',
            background: BRAND.white,
            borderRadius: 999,
            padding: '10px 22px',
            fontSize: 24,
            color: BRAND.deep,
          }}
        >
          StepQ Blog · {category}
        </div>
        <div
          style={{
            display: 'flex',
            fontFamily: 'Fredoka',
            fontSize: 60,
            lineHeight: 1.08,
            letterSpacing: '-0.02em',
          }}
        >
          {title}
        </div>
        <div style={{ display: 'flex', fontSize: 28, lineHeight: 1.3 }}>
          stepq.in/blog · Walk with Piko, no smartwatch needed
        </div>
      </div>
      <img src={pikoDataUri(mood)} width={340} height={340} alt="" />
    </div>,
    { ...size, fonts: await brandFonts() },
  );
}
