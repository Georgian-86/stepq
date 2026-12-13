'use client';

import { useEffect } from 'react';

/**
 * Hands the link straight to the app. Normally Android opens StepQ itself and this page never
 * loads; when it does load (the link was opened inside a browser), this sends it on to the app.
 */
export function OpenApp({ href }: { href: string }) {
  useEffect(() => {
    if (/android/i.test(navigator.userAgent)) window.location.replace(href);
  }, [href]);
  return null;
}
