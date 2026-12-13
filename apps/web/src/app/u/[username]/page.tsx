import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buttonClass } from '@/components/ui/Button';
import { openInAppHref, profileUsername } from '@/lib/profileLink';
import { OpenApp } from './OpenApp';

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
 * If the link is opened inside a browser, this page hands it on to the app. It reads no data: only the
 * username in the link is shown.
 */
export default async function SharedProfilePage({ params }: Props) {
  const name = profileUsername((await params).username);
  if (!name) notFound();
  const href = openInAppHref(name);
  // Kept outside the site layout: no menu, footer, waitlist or cookie pop-ups, only the hand-off.
  return (
    <main className="flex min-h-dvh items-center justify-center bg-page px-[20px]">
      <OpenApp href={href} />
      <div className="flex w-full max-w-[440px] flex-col items-center gap-[18px] rounded-(--radius-form) bg-white p-l text-center shadow-card sm:p-[40px]">
        <h1 className="type-web-h2 text-ink">Opening @{name} in StepQ</h1>
        <p className="type-web-body text-muted">If StepQ didn&apos;t open, tap the button below.</p>
        <a href={href} className={buttonClass('primary', 'w-full')}>
          Open in StepQ
        </a>
        <Link href="/?ref=profile" className={buttonClass('text')}>
          Don&apos;t have StepQ yet?
        </Link>
      </div>
    </main>
  );
}
