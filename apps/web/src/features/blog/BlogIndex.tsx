import Link from 'next/link';
import { GUTTER, WAITLIST_HREF } from '@/components/site/links';
import { Piko } from '@/components/site/Piko';
import { buttonClass } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { BLOG_POSTS } from '@/content/blog';

/** StepQ /blog index: clean editorial hub matching StepQ's mint/leaf design tokens. */
export function BlogIndex() {
  return (
    <>
      <section aria-labelledby="blog-hero-title" className="bg-mint">
        <div
          className={`mx-auto flex max-w-[1440px] flex-col gap-m py-[48px] md:py-[64px] ${GUTTER}`}
        >
          <p className="type-web-small-strong inline-flex w-fit items-center gap-s rounded-pill bg-white px-[14px] py-s text-deep">
            <Icon name="footprints-deep" />
            StepQ Journal · India Walking Guides
          </p>
          <h1
            id="blog-hero-title"
            className="type-web-hero max-w-[900px] text-ink max-md:text-[44px] max-md:leading-[48px]"
          >
            Walk smarter in India, no smartwatch needed.
          </h1>
          <p className="type-web-lead max-w-[720px] text-muted">
            Practical guides on counting steps from your phone, avoiding battery-draining GPS apps,
            building everyday habits like post-dinner <em>shatapavali</em>, and walking with
            friends.
          </p>
          <div className="pt-s">
            <Link href={WAITLIST_HREF} className={buttonClass('primary')}>
              Reserve your @username
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="articles-title" className="bg-page">
        <div
          className={`mx-auto flex max-w-[1440px] flex-col gap-xl py-[56px] lg:py-[72px] ${GUTTER}`}
        >
          <div className="flex flex-col gap-s">
            <h2 id="articles-title" className="type-web-h1 text-ink max-md:text-[36px]">
              Latest guides
            </h2>
            <p className="type-web-body text-muted">
              No hype and no spammy clickbait, just practical walking guides built for Indian phones
              and routines.
            </p>
          </div>

          <ul className="grid gap-l md:grid-cols-2 lg:grid-cols-3">
            {BLOG_POSTS.map((post) => (
              <li key={post.slug} className="flex">
                <article className="flex w-full flex-col justify-between gap-l rounded-l edge bg-white p-[28px]">
                  <div className="flex flex-col gap-m">
                    <div className="flex items-center justify-between gap-s rounded-m bg-leaf-soft px-m py-m">
                      <span className="type-web-small-strong rounded-pill bg-white px-[12px] py-[4px] text-deep">
                        {post.category}
                      </span>
                      <Piko mood={post.pikoMood} size={56} />
                    </div>

                    <div className="type-web-small flex items-center gap-s text-muted">
                      <time dateTime={post.publishedAt}>{post.publishedAt}</time>
                      <span aria-hidden="true">·</span>
                      <span>{post.readingTime}</span>
                    </div>

                    <h3 className="type-web-h3 text-ink">
                      <Link href={`/blog/${post.slug}`} className="hover:text-deep">
                        {post.title}
                      </Link>
                    </h3>
                    <p className="type-web-body text-muted">{post.description}</p>
                  </div>

                  <div className="pt-s">
                    <Link
                      href={`/blog/${post.slug}`}
                      className={buttonClass('primary', 'w-full justify-center')}
                    >
                      Read guide
                    </Link>
                  </div>
                </article>
              </li>
            ))}
          </ul>

          <div className="flex flex-col items-start gap-l rounded-l bg-leaf-soft px-l py-[28px] md:flex-row md:items-center md:gap-[28px] md:px-xl">
            <Piko mood="happy" size={88} />
            <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
              <h2 className="type-web-h3 text-ink">Want rewards for the steps you already take?</h2>
              <p className="type-web-body text-muted">
                StepQ is launching soon on Android and iOS. Join the waitlist and lock your custom
                handle before launch.
              </p>
            </div>
            <Link href={WAITLIST_HREF} className={buttonClass('primary', 'shrink-0')}>
              Join the waitlist
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
