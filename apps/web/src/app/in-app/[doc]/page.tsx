import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LegalPage } from '@/features/privacy/PrivacyPolicy';
import { IN_APP_DOCS, isInAppDoc, linksForApp } from '../legal';

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(IN_APP_DOCS).map((doc) => ({ doc }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ doc: string }>;
}): Promise<Metadata> {
  const { doc } = await params;
  if (!isInAppDoc(doc)) return {};
  return {
    title: IN_APP_DOCS[doc].title,
    // The site's own page is the one to index.
    alternates: { canonical: `/${doc}` },
    robots: { index: false, follow: true },
  };
}

/** A legal page for the app's in-app browser (stepq-app `InAppLinks`). */
export default async function InAppLegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  if (!isInAppDoc(doc)) notFound();
  const { title, markdown } = IN_APP_DOCS[doc];
  return (
    <main id="main">
      <LegalPage title={title} markdown={linksForApp(markdown)} embedded />
    </main>
  );
}
