import { JsonLd } from '@/components/site/JsonLd';
import { SITE_URL } from '@/content/blog';
import { HelpBuild } from '@/features/home/HelpBuild';
import { Hero } from '@/features/home/Hero';
import { HowItWorks } from '@/features/home/HowItWorks';

const homeJsonLd: Record<string, unknown> = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      name: 'StepQ',
      url: SITE_URL,
      email: 'connect@stepq.in',
      description:
        'A walking app for India. Track daily steps with your phone — no smartwatch needed — walk with friends, join Mumbai QRuns, and earn brand rewards with Piko.',
    },
    {
      '@type': 'WebSite',
      name: 'StepQ',
      url: SITE_URL,
      inLanguage: 'en-IN',
    },
    {
      '@type': 'MobileApplication',
      name: 'StepQ',
      operatingSystem: 'Android, iOS',
      applicationCategory: 'HealthApplication',
      url: SITE_URL,
      description:
        'Pre-launch walking habit and step rewards app for India using built-in phone step counting without a wearable.',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
        availability: 'https://schema.org/PreOrder',
      },
    },
  ],
};

/**
 * W01 Home · Before launch (`9:85`). W02/W03 (`?modal=reserve` / `?modal=reserved`) and the
 * waitlist state live in the site layout, so the timed pop-up can join from any page.
 */
export default function HomePage() {
  return (
    <>
      <JsonLd data={homeJsonLd} />
      <Hero />
      <HowItWorks />
      <HelpBuild />
    </>
  );
}
