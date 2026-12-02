import { redirect } from 'next/navigation';
import { asAdmin } from '@/server/admin/data';
import { readModeration } from '@/server/admin/moderation';
import { signedInUser } from '@/server/admin/session';
import { first, type Params } from '../../params';
import { HelpInbox, ReportQueue } from '../../ModerationPanel';

export const dynamic = 'force-dynamic';

/**
 * Moderation: reported Community posts and help messages from the app. Reads and writes run
 * as the signed-in admin; Postgres checks access.
 */
export default async function ModerationPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await signedInUser();
  if (!user) redirect('/admin/login');
  const params = await searchParams;
  const showAll = first(params.help) === 'all';
  const data = await asAdmin(user, (c) => readModeration(c, { help: showAll ? 'all' : 'open' }));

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
        <h1 className="type-app-title">Moderation</h1>
        <p className="type-web-small mt-1 max-w-[640px] text-muted">
          Reported posts and messages from the app. Check this every day.
        </p>
      </header>
      {!data.ready ? (
        <section className="rounded-card bg-white p-5 shadow-card">
          <h2 className="type-app-subheading mb-1">
            Moderation isn&apos;t set up in the database yet
          </h2>
          <p className="type-web-small text-muted">
            Run <code>20261202000000_production_readiness.sql</code> (from the app repo&apos;s
            supabase/migrations) in the Supabase SQL editor, then reload this page.
          </p>
        </section>
      ) : (
        <>
          <ReportQueue posts={data.reports} />
          <HelpInbox messages={data.help} open={data.openHelp} showAll={showAll} />
        </>
      )}
    </main>
  );
}
