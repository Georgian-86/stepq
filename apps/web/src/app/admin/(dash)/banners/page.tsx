import { redirect } from 'next/navigation';
import { readBanners } from '@/server/admin/banners';
import { asAdmin } from '@/server/admin/data';
import { signedInUser } from '@/server/admin/session';
import { BannerList } from '../../BannersPanel';

export const dynamic = 'force-dynamic';

/**
 * Home banners: the swipeable banners on the app's Home screen. Reads and writes run as the
 * signed-in admin; Postgres checks access.
 */
export default async function BannersPage() {
  const user = await signedInUser();
  if (!user) redirect('/admin/login');
  const data = await asAdmin(user, (c) => readBanners(c));

  if (!data) {
    return (
      <div className="p-6">
        <h1 className="type-app-title mb-2">No admin access</h1>
      </div>
    );
  }
  return (
    <main className="flex flex-col gap-5 p-4 md:p-6">
      <header>
        <h1 className="type-app-title">Home banners</h1>
        <p className="type-web-small mt-1 max-w-[640px] text-muted">
          The swipeable banners on the app&apos;s Home screen. Changes show the next time someone
          opens Home. Switch a banner off to hide it without deleting it.
        </p>
      </header>
      {!data.ready ? (
        <section className="rounded-card bg-white p-5 shadow-card">
          <h2 className="type-app-subheading mb-1">
            Banners aren&apos;t set up in the database yet
          </h2>
          <p className="type-web-small text-muted">
            Run <code>20261214000000_home_banners.sql</code> (from the app repo&apos;s
            supabase/migrations) in the Supabase SQL editor, then reload this page. Until then the
            app shows its five built-in banners.
          </p>
        </section>
      ) : (
        <BannerList banners={data.banners} />
      )}
    </main>
  );
}
