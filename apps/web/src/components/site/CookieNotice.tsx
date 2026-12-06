'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { setCountingOptOut } from './Tracker';

/** Set once the visitor has answered the notice, so it shows only once per browser. */
export const NOTICE_KEY = 'stepq.cookieNotice';
/** Lets an end-to-end test see the notice in an automated browser. */
export const NOTICE_FORCE_KEY = 'stepq.cookieNotice.force';

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Whether the notice should show now: not answered yet, not on the cookie policy itself. */
export function noticeNeeded(pathname: string): boolean {
  if (pathname.startsWith('/cookies')) return false;
  if (read(NOTICE_KEY)) return false;
  // Automated browsers (tests, Lighthouse, crawlers) don't get it unless a test asks.
  if (navigator.webdriver && read(NOTICE_FORCE_KEY) !== '1') return false;
  return true;
}

/**
 * The site's one cookie notice: a small card at the bottom of the screen until the visitor
 * answers. The site sets no tracking cookies; the only choice is the anonymous visit counting
 * (see Tracker), which "Turn off counting" switches off. The choice can be changed later on
 * /cookies.
 */
export function CookieNotice() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(noticeNeeded(pathname)), [pathname]);
  if (!open) return null;

  const answer = (countingOff: boolean) => {
    if (countingOff) setCountingOptOut(true);
    try {
      window.localStorage.setItem(NOTICE_KEY, countingOff ? 'counting-off' : 'ok');
    } catch {
      // Storage blocked: it shows again next time, which is harmless.
    }
    setOpen(false);
  };

  return (
    <section
      role="region"
      aria-label="Cookie notice"
      className="fixed inset-x-s bottom-s z-40 mx-auto flex max-w-[560px] flex-col gap-s rounded-(--radius-card) border border-line bg-white p-m shadow-card sm:inset-x-auto sm:left-l sm:mx-0"
    >
      <p className="type-web-small text-ink">
        We don&apos;t use tracking cookies. We count visits anonymously to improve the site.{' '}
        <Link href="/cookies" className="text-deep underline">
          Cookie policy
        </Link>
      </p>
      <div className="flex flex-wrap items-center gap-s">
        <button
          type="button"
          onClick={() => answer(false)}
          className="type-web-small-strong min-h-[44px] rounded-pill bg-deep px-l text-white"
        >
          OK
        </button>
        <button
          type="button"
          onClick={() => answer(true)}
          className="type-web-small min-h-[44px] px-s text-deep underline"
        >
          Turn off counting
        </button>
      </div>
    </section>
  );
}
