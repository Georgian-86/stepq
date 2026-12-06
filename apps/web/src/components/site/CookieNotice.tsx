'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { readConsent, saveConsent, type ConsentChoice } from './consent';

/** Lets an end-to-end test see the banner in an automated browser. */
export const NOTICE_FORCE_KEY = 'stepq.cookieNotice.force';

/** Whether the banner should show now: no choice yet, and not on the cookie policy itself. */
export function noticeNeeded(pathname: string): boolean {
  if (pathname.startsWith('/cookies')) return false;
  if (readConsent()) return false;
  // Automated browsers (tests, Lighthouse, crawlers) don't get it unless a test asks.
  let forced = false;
  try {
    forced = window.localStorage.getItem(NOTICE_FORCE_KEY) === '1';
  } catch {
    forced = false;
  }
  if (navigator.webdriver && !forced) return false;
  return true;
}

function CookieIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none">
      <path
        d="M12 3a9 9 0 1 0 9 9 3 3 0 0 1-3.5-3A3 3 0 0 1 14 5.5 3 3 0 0 1 12 3Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="8.5" cy="10.5" r="1.2" fill="currentColor" />
      <circle cx="10.5" cy="15.5" r="1.2" fill="currentColor" />
      <circle cx="15.5" cy="14.5" r="1.2" fill="currentColor" />
    </svg>
  );
}

/**
 * The cookie consent banner, until the visitor chooses. The site sets no tracking cookies; the
 * one optional thing is anonymous visit counting (see Tracker), which stays off unless the
 * visitor accepts. Accept and Decline carry equal weight. The choice is kept in this browser and
 * recorded on the server (see saveConsent), and can be changed on /cookies.
 */
export function CookieNotice() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(noticeNeeded(pathname)), [pathname]);
  if (!open) return null;

  const answer = (choice: ConsentChoice) => {
    saveConsent(choice, 'banner');
    setOpen(false);
  };

  const button =
    'type-web-small-strong inline-flex min-h-[44px] flex-1 items-center justify-center rounded-pill px-l transition-colors sm:flex-none';

  return (
    <section
      role="region"
      aria-label="Cookie consent"
      aria-describedby="cookie-consent-text"
      className="fixed inset-x-s bottom-s z-40 mx-auto max-w-[880px] rounded-(--radius-card) border border-line bg-white p-m shadow-card md:inset-x-l md:bottom-l md:p-l"
    >
      <div className="flex flex-col gap-m md:flex-row md:items-center md:gap-l">
        <div className="flex flex-1 items-start gap-s">
          <span className="grid size-[40px] shrink-0 place-items-center rounded-full bg-mint text-deep">
            <CookieIcon />
          </span>
          <div className="flex flex-col gap-[4px]">
            <h2 className="type-web-body-strong text-ink">Your privacy, your choice</h2>
            <p id="cookie-consent-text" className="type-web-small text-muted">
              We use no advertising or tracking cookies. With your OK, we count page visits
              anonymously to learn what helps people. You can change this any time in our{' '}
              <Link href="/cookies" className="text-deep underline underline-offset-2">
                Cookie policy
              </Link>
              .
            </p>
          </div>
        </div>
        <div className="flex gap-s md:shrink-0">
          <button
            type="button"
            onClick={() => answer('declined')}
            className={`${button} border border-deep bg-white text-deep hover:bg-mint`}
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => answer('accepted')}
            className={`${button} border border-deep bg-deep text-white hover:bg-ink`}
          >
            Accept
          </button>
        </div>
      </div>
    </section>
  );
}
