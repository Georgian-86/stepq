'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Piko } from '@/components/site/Piko';
import { Modal } from '@/components/ui/Modal';
import { WaitlistForm } from './WaitlistCard';
import { useWaitlist } from './WaitlistState';

/** How long after landing the pop-up appears (client request). */
export const POPUP_DELAY_MS = 5000;
/** Lets the end-to-end test see the pop-up in an automated browser. */
export const FORCE_KEY = 'stepq.popup.force';
/** Ensures the timed pop-up appears at most once across all /blog pages. */
export const BLOG_POPUP_SEEN_KEY = 'stepq.blogPopup.seen';

let blogPopupSeenMemory = false;

/** Pages where a sales pop-up would get in the way. */
const QUIET_PATHS = [
  /^\/confirm/,
  /^\/privacy/,
  /^\/terms/,
  /^\/grievance/,
  /^\/cookies/,
  /^\/delete-account/,
  /^\/parent-consent/,
  /\/sent$/,
  /\/thank-you$/,
  /\/received$/,
];

const isBlogPath = (pathname: string) => pathname === '/blog' || pathname.startsWith('/blog/');

function forced(): boolean {
  try {
    return window.localStorage.getItem(FORCE_KEY) === '1';
  } catch {
    return false;
  }
}

function blogPopupSeen(): boolean {
  if (blogPopupSeenMemory) return true;
  try {
    return window.localStorage.getItem(BLOG_POPUP_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markBlogPopupSeen() {
  blogPopupSeenMemory = true;
  try {
    window.localStorage.setItem(BLOG_POPUP_SEEN_KEY, '1');
  } catch {
    // Storage blocked: in-memory flag still stops repeat pop-ups during this session.
  }
}

/** Whether, right now, the pop-up may open. Re-checked when the timer fires. */
export function popupAllowed(pathname: string): boolean {
  if (QUIET_PATHS.some((re) => re.test(pathname))) return false;
  // Automated browsers (tests, Lighthouse, crawlers) don't get it unless a test asks.
  if (navigator.webdriver && !forced()) return false;
  if (isBlogPath(pathname) && !forced() && blogPopupSeen()) return false;
  // Not on top of another dialog, and not while someone is already using the page's form.
  if (document.querySelector('[role="dialog"]')) return false;
  if (new URLSearchParams(window.location.search).has('modal')) return false;
  if (document.activeElement?.closest('#waitlist')) return false;
  return true;
}

/** Test helper so unit tests start with clean in-memory state. */
export function resetBlogPopupMemoryForTest() {
  blogPopupSeenMemory = false;
}

/**
 * The timed waitlist pop-up (client request, not in Figma): 5 s after every page load,
 * including refreshes; closing it hides it until the next load. On /blog pages it opens
 * at most once per browser. Skipped for people who already joined, who are using the page's
 * waitlist form, on quiet pages, and when another dialog is open.
 */
export function WaitlistPopup() {
  const pathname = usePathname();
  const { join, loaded } = useWaitlist();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!loaded || join) return;
    let cancelled = false;
    // Someone who starts on the page's own form has found it: no pop-up.
    const onFocus = (e: FocusEvent) => {
      if ((e.target as Element | null)?.closest?.('#waitlist')) cancelled = true;
    };
    document.addEventListener('focusin', onFocus);
    const t = window.setTimeout(() => {
      if (cancelled || !popupAllowed(pathname)) return;
      if (isBlogPath(pathname)) markBlogPopupSeen();
      setOpen(true);
    }, POPUP_DELAY_MS);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('focusin', onFocus);
    };
  }, [loaded, join, pathname]);

  const dismiss = () => setOpen(false);

  return (
    <Modal open={open} onClose={dismiss} labelledBy="popup-waitlist-title">
      <div className="flex flex-col items-center">
        <Piko mood="happy" size={96} motion="cheer" className="mb-s" />
      </div>
      <WaitlistForm
        idPrefix="popup"
        headingId="popup-waitlist-title"
        onJoined={() => setOpen(false)}
      />
      <div className="mt-s flex justify-center">
        <button
          type="button"
          onClick={dismiss}
          className="type-web-body-strong inline-flex min-h-[44px] items-center px-xs text-deep"
        >
          Not now
        </button>
      </div>
    </Modal>
  );
}
