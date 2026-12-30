import Link from 'next/link';
import { JsonLd } from '@/components/site/JsonLd';
import { GUTTER, WAITLIST_HREF } from '@/components/site/links';
import { Piko } from '@/components/site/Piko';
import { buttonClass } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { SITE_URL, type BlogPost } from '@/content/blog';
import { renderSafeMarkdown } from '@/lib/markdown';

const articleProse =
  'type-web-body text-muted [&_h2]:type-web-h2 [&_h2]:mt-[40px] [&_h2]:mb-[16px] [&_h2]:text-ink [&_h2:first-child]:mt-0 ' +
  '[&_h3]:type-web-h3 [&_h3]:mt-[28px] [&_h3]:mb-[12px] [&_h3]:text-ink ' +
  '[&_p]:mb-[20px] [&_ul]:mb-[24px] [&_ul]:list-disc [&_ul]:space-y-[8px] [&_ul]:pl-[24px] ' +
  '[&_ol]:mb-[24px] [&_ol]:list-decimal [&_ol]:space-y-[8px] [&_ol]:pl-[24px] ' +
  '[&_code]:rounded-[6px] [&_code]:bg-mint [&_code]:px-[6px] [&_code]:py-[2px] [&_code]:text-ink [&_code]:type-web-small ' +
  '[&_.table-wrap]:my-[24px] [&_.table-wrap]:overflow-x-auto [&_.table-wrap]:rounded-m [&_.table-wrap]:edge [&_.table-wrap]:bg-white ' +
  '[&_table]:w-full [&_table]:min-w-[540px] [&_table]:border-collapse ' +
  '[&_th]:border-b [&_th]:border-line [&_th]:bg-mint [&_th]:px-m [&_th]:py-[12px] [&_th]:text-left [&_th]:type-web-small-strong [&_th]:text-ink ' +
  '[&_td]:border-b [&_td]:border-line [&_td]:px-m [&_td]:py-[12px] [&_td]:align-top [&_td]:type-web-small [&_tr:last-child_td]:border-b-0 ' +
  '[&_a]:font-bold [&_a]:text-deep [&_a]:underline [&_strong]:text-ink';

/** StepQ article template with TOC sidebar, visible AEO FAQs, and JSON-LD schema. */
export function BlogArticle({ post }: { post: BlogPost }) {
  const rendered = renderSafeMarkdown(post.bodyMarkdown);
  const tocHeadings =
    post.faqs.length > 0
      ? [...rendered.headings, { id: 'faq', text: 'Frequently asked questions' }]
      : rendered.headings;

  const url = `${SITE_URL}/blog/${post.slug}`;

  const blogPostingSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    mainEntityOfPage: url,
    inLanguage: 'en-IN',
    keywords: post.keywords.join(', '),
    image: [`${url}/opengraph-image`],
    author: { '@type': 'Organization', name: 'StepQ', url: SITE_URL },
    publisher: { '@type': 'Organization', name: 'StepQ', url: SITE_URL },
  };

  const breadcrumbSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog` },
      { '@type': 'ListItem', position: 3, name: post.title, item: url },
    ],
  };

  const faqSchema: Record<string, unknown> | null =
    post.faqs.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: post.faqs.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: { '@type': 'Answer', text: item.answer },
          })),
        }
      : null;

  return (
    <>
      <JsonLd data={blogPostingSchema} />
      <JsonLd data={breadcrumbSchema} />
      {faqSchema && <JsonLd data={faqSchema} />}

      <section aria-labelledby="article-title" className="bg-mint">
        <div
          className={`mx-auto flex max-w-[1440px] flex-col gap-l py-[44px] md:py-[64px] ${GUTTER}`}
        >
          <nav
            aria-label="Breadcrumb"
            className="type-web-small flex flex-wrap items-center gap-s text-muted"
          >
            <Link href="/" className="hover:text-deep hover:underline">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/blog" className="hover:text-deep hover:underline">
              Blog
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-ink">{post.category}</span>
          </nav>

          <div className="grid items-center gap-xl lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="flex flex-col gap-m">
              <div className="type-web-small-strong flex flex-wrap items-center gap-s text-deep">
                <span className="rounded-pill bg-white px-[14px] py-[6px]">{post.category}</span>
                <span className="text-muted">·</span>
                <time dateTime={post.publishedAt} className="text-muted">
                  {post.publishedAt}
                </time>
                <span className="text-muted">·</span>
                <span className="text-muted">{post.readingTime}</span>
              </div>
              <h1
                id="article-title"
                className="type-web-h1 text-ink max-md:text-[34px] max-md:leading-[40px]"
              >
                {post.title}
              </h1>
              <p className="type-web-lead text-muted">{post.description}</p>
            </div>

            <div
              role="img"
              aria-label={post.coverAlt}
              className="flex flex-col items-center gap-m rounded-l bg-leaf p-l text-center shadow-card"
            >
              <span className="type-web-small-strong inline-flex items-center gap-s rounded-pill bg-white px-[14px] py-[6px] text-deep">
                <Icon name="footprints-deep" />
                {post.coverKicker}
              </span>
              <Piko mood={post.pikoMood} size={120} />
              <p className="type-web-small-strong text-ink">StepQ · No smartwatch needed</p>
            </div>
          </div>
        </div>
      </section>

      <div
        className={`mx-auto flex max-w-[1440px] flex-col gap-[40px] py-[56px] lg:flex-row lg:gap-[64px] lg:py-[80px] ${GUTTER}`}
      >
        {tocHeadings.length > 0 && (
          <nav
            aria-label="On this page"
            className="flex h-fit flex-col gap-[6px] self-stretch rounded-[20px] bg-page p-l lg:w-[300px] lg:shrink-0 lg:self-start lg:sticky lg:top-[24px]"
          >
            <p className="type-label text-muted">On this page</p>
            {tocHeadings.map((h) => (
              <a
                key={h.id}
                href={`#${h.id}`}
                className="type-web-small-strong py-[2px] text-deep hover:underline"
              >
                {h.text}
              </a>
            ))}
          </nav>
        )}

        <article className="min-w-0 flex-1">
          <div className={articleProse} dangerouslySetInnerHTML={{ __html: rendered.html }} />

          <aside
            aria-label="StepQ early access"
            className="my-[40px] flex flex-col items-start gap-m rounded-l bg-leaf-soft p-l md:flex-row md:items-center md:justify-between"
          >
            <div className="flex flex-col gap-[4px]">
              <p className="type-web-h3 text-ink">
                Tired of solo step counters or GPS battery drain?
              </p>
              <p className="type-web-body text-muted">
                StepQ counts daily steps in the background using just your phone, pairs goals (5k to
                12k+) with Piko, and gives you real brand perks.
              </p>
            </div>
            <Link href={WAITLIST_HREF} className={buttonClass('primary', 'shrink-0')}>
              Reserve @username
            </Link>
          </aside>

          {post.faqs.length > 0 && (
            <section aria-labelledby="faq" className="mt-[48px] flex flex-col gap-l">
              <h2 id="faq" className="type-web-h2 text-ink">
                Frequently asked questions
              </h2>
              <div className="flex flex-col gap-m">
                {post.faqs.map((item) => (
                  <div key={item.question} className="rounded-l edge bg-page p-l">
                    <h3 className="type-web-h3 mb-s text-ink">{item.question}</h3>
                    <p className="type-web-body text-muted">{item.answer}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="mt-[48px] flex flex-col items-start gap-l rounded-l bg-mint p-l md:flex-row md:items-center md:gap-[28px]">
            <Piko mood="happy" size={88} />
            <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
              <h2 className="type-web-h3 text-ink">Join StepQ before Android & iOS launch</h2>
              <p className="type-web-body text-muted">
                Lock your custom @username on the India waitlist and get notified as soon as early
                access opens.
              </p>
            </div>
            <Link href={WAITLIST_HREF} className={buttonClass('primary', 'shrink-0')}>
              Join the waitlist
            </Link>
          </div>
        </article>
      </div>
    </>
  );
}
