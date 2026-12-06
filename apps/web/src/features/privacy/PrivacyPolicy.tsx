import type { ReactNode } from 'react';
import { GUTTER } from '@/components/site/links';
import { site, type SiteContent } from '@/content/site';
import { renderPolicy } from './markdown';

const body =
  'type-web-body text-muted [&_h2]:type-web-h3 [&_h2]:mt-[28px] [&_h2]:mb-[28px] [&_h2]:text-ink [&_h2:first-child]:mt-0 ' +
  '[&_h3]:type-web-body-strong [&_h3]:mt-[28px] [&_h3]:mb-[12px] [&_h3]:text-ink ' +
  '[&_p]:mb-[28px] [&_ul]:mb-[28px] [&_ul]:list-disc [&_ul]:pl-[24px] [&_ol]:mb-[28px] [&_ol]:list-decimal [&_ol]:pl-[24px] ' +
  '[&_a]:text-deep [&_a]:underline [&_strong]:text-ink';

/** W15 Privacy policy (`11:1108`): mint title band, "On this page" card, policy sections. */
export function PrivacyPolicy({ content = site }: { content?: SiteContent }) {
  return <LegalPage title="Privacy policy" markdown={content.privacyPolicy} />;
}

/**
 * A legal page in the W15 layout: privacy policy, terms of use, grievance officer. `embedded`
 * is the app's in-app version: a smaller title band and no "On this page" card, so the text
 * starts near the top of a phone screen.
 */
export function LegalPage({
  title,
  markdown,
  embedded = false,
  intro,
}: {
  title: string;
  markdown: string;
  embedded?: boolean;
  /** Shown under the title, e.g. the visit-counting choice on /cookies. */
  intro?: ReactNode;
}) {
  const policy = renderPolicy(markdown);
  return (
    <>
      <section aria-labelledby="legal-title" className="bg-mint">
        <div
          className={`mx-auto flex max-w-[1440px] flex-col gap-[12px] ${embedded ? 'py-[28px]' : 'py-[48px] md:py-[64px]'} ${GUTTER}`}
        >
          <h1
            id="legal-title"
            className={
              embedded
                ? 'type-web-h3 text-ink'
                : 'type-web-hero text-ink max-md:text-[44px] max-md:leading-[48px]'
            }
          >
            {title}
          </h1>
          {intro}
        </div>
      </section>
      <div
        className={`mx-auto flex max-w-[1440px] flex-col gap-[40px] ${embedded ? 'py-[28px]' : 'py-[56px] lg:flex-row lg:gap-[64px] lg:py-[88px]'} ${GUTTER}`}
      >
        {!embedded && policy.headings.length > 0 && (
          <nav
            aria-label="On this page"
            className="flex h-fit flex-col gap-[4px] self-stretch rounded-[20px] bg-page p-l lg:w-[300px] lg:shrink-0 lg:self-start"
          >
            <p className="type-label text-muted">On this page</p>
            {policy.headings.map((h) => (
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
        <div
          className={`min-w-0 flex-1 ${body}`}
          dangerouslySetInnerHTML={{ __html: policy.html }}
        />
      </div>
    </>
  );
}
