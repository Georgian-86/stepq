'use client';

import { useEffect, useState } from 'react';
import { CONSENT_EVENT, readConsent, saveConsent, type Consent } from './consent';

const when = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * The /cookies page's control for the choice made in the cookie banner. Changing it here is
 * saved and recorded the same way (see saveConsent).
 */
export function ConsentSettings() {
  const [consent, setConsent] = useState<Consent | null | undefined>(undefined);
  useEffect(() => {
    setConsent(readConsent());
    const onChange = () => setConsent(readConsent());
    window.addEventListener(CONSENT_EVENT, onChange);
    return () => window.removeEventListener(CONSENT_EVENT, onChange);
  }, []);
  if (consent === undefined) return null;

  const status = !consent
    ? "You haven't chosen yet, so visits are not counted."
    : consent.choice === 'accepted'
      ? `You accepted anonymous visit counting on ${when(consent.at)}.`
      : `You declined anonymous visit counting on ${when(consent.at)}.`;

  const button =
    'type-web-small-strong inline-flex min-h-[44px] items-center justify-center rounded-pill border border-deep px-l transition-colors disabled:cursor-default';

  return (
    <section
      aria-label="Your cookie choice"
      className="flex flex-col gap-s rounded-(--radius-card) border border-line bg-white p-m md:flex-row md:items-center md:justify-between"
    >
      <p className="type-web-small text-ink" role="status">
        {status}
      </p>
      <div className="flex gap-s">
        <button
          type="button"
          disabled={consent?.choice === 'declined'}
          aria-pressed={consent?.choice === 'declined'}
          onClick={() => saveConsent('declined', 'settings')}
          className={`${button} bg-white text-deep hover:bg-mint disabled:bg-mint`}
        >
          {consent?.choice === 'declined' ? 'Declined' : 'Decline'}
        </button>
        <button
          type="button"
          disabled={consent?.choice === 'accepted'}
          aria-pressed={consent?.choice === 'accepted'}
          onClick={() => saveConsent('accepted', 'settings')}
          className={`${button} bg-deep text-white hover:bg-ink disabled:opacity-70`}
        >
          {consent?.choice === 'accepted' ? 'Accepted' : 'Accept'}
        </button>
      </div>
    </section>
  );
}
