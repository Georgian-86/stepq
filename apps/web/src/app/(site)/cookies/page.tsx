import type { Metadata } from 'next';
import { CountingChoice } from '@/components/site/CountingChoice';
import { COOKIE_POLICY } from '@/content/legal';
import { LegalPage } from '@/features/privacy/PrivacyPolicy';

export const metadata: Metadata = {
  title: 'Cookie policy',
  description: 'Every cookie and browser storage item stepq.in uses, why, and for how long.',
};

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookie policy"
      markdown={COOKIE_POLICY}
      // Where the choice made in the cookie notice can be changed later.
      intro={
        <div className="type-web-body text-ink">
          <CountingChoice />
        </div>
      }
    />
  );
}
