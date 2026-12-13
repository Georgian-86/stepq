import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { GUTTER } from '@/components/site/links';
import { buttonClass } from '@/components/ui/Button';
import { openInAppHref, profileUsername } from '@/lib/profileLink';

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const name = profileUsername((await params).username);
  return {
    title: name ? `Walk with @${name} on StepQ` : 'StepQ',
    description: name ? `Add @${name} as a friend on StepQ.` : undefined,
    // Profile links are shared one to one; they don't belong in search results.
    robots: { index: false, follow: false },
  };
}

/**
 * stepq.in/u/<username>, the link behind "Share my profile" in the app. With StepQ installed,
 * Android opens the app straight on this person (App Links) and this page is never seen.
 * Without it, this page offers to open the app or get it. It reads no data: only the
 * username in the link is shown.
 */
export default async function SharedProfilePage({ params }: Props) {
  const name = profileUsername((await params).username);
  if (!name) notFound();
  return (
    <section
      aria-label="Shared profile"
      className={`flex justify-center bg-page py-[72px] lg:py-[120px] ${GUTTER}`}
    >
      <div className="flex w-full max-w-[560px] flex-col items-center gap-[18px] rounded-(--radius-form) bg-white p-l text-center shadow-card sm:p-[40px]">
        <h1 className="type-web-h2 text-ink">Walk with @{name}</h1>
        <p className="type-web-body text-muted">
          @{name} wants to be your friend on StepQ. Open the app to see their profile and add them.
        </p>
        <a href={openInAppHref(name)} className={buttonClass('primary', 'w-full')}>
          Open in StepQ
        </a>
        <Link href="/?ref=profile" className={buttonClass('text')}>
          Don&apos;t have StepQ yet? Get it here
        </Link>
      </div>
    </section>
  );
}
