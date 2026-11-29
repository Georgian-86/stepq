import type { Metadata } from 'next';
import { GUTTER } from '@/components/site/links';
import { buttonClass } from '@/components/ui/Button';
import { getPrefs, PREF_KEYS, PREF_LABELS, userFromToken, type Prefs } from '@/server/email/prefs';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Email preferences',
  robots: { index: false, follow: false },
};

type Params = { t?: string; unsubscribe?: string; saved?: string };

/**
 * Opened from the links in StepQ's emails (signed, so no sign-in is needed). A plain form that
 * posts to /api/email/preferences, so it works without JavaScript too.
 */
export default async function EmailPreferencesPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const params = await searchParams;
  const token = params.t ?? '';
  let prefs: Prefs | null = null;
  try {
    prefs = await getPrefs(userFromToken(token));
  } catch {
    prefs = null;
  }

  return (
    <section
      aria-labelledby="prefs-title"
      className={`flex justify-center bg-page py-[56px] lg:py-[96px] ${GUTTER}`}
    >
      <div className="flex w-full max-w-[560px] flex-col gap-l rounded-[24px] bg-white p-l md:p-xl">
        <h1 id="prefs-title" className="type-web-h3 text-ink">
          Email preferences
        </h1>
        {!prefs ? (
          <p className="type-web-body text-muted">
            This link is not valid any more. Open the link in a newer StepQ email, or write to
            connect@stepq.in and we will update your choices for you.
          </p>
        ) : (
          <>
            {params.saved && (
              <p
                role="status"
                className="type-web-body-strong rounded-[16px] bg-leaf-soft p-m text-ink"
              >
                {prefs.unsubscribedAll
                  ? 'Done. You won’t get any more of these emails.'
                  : 'Saved. Thanks for letting us know.'}
              </p>
            )}
            <p className="type-web-body text-muted">
              Choose which emails StepQ sends you. Emails about your account, your Pro plan and your
              privacy always go out, because they are about things you need to know.
            </p>
            {params.unsubscribe && !prefs.unsubscribedAll && (
              <form method="post" action="/api/email/preferences">
                <input type="hidden" name="t" value={token} />
                <input type="hidden" name="all" value="off" />
                <button type="submit" className={buttonClass('primary', 'w-full')}>
                  Unsubscribe from all of these emails
                </button>
              </form>
            )}
            <form method="post" action="/api/email/preferences" className="flex flex-col gap-m">
              <input type="hidden" name="t" value={token} />
              <fieldset className="flex flex-col gap-m">
                <legend className="type-web-body-strong mb-s text-ink">Send me</legend>
                {PREF_KEYS.map((k) => (
                  <label key={k} className="flex cursor-pointer items-start gap-[12px]">
                    <input
                      type="checkbox"
                      name={k}
                      defaultChecked={!prefs.unsubscribedAll && prefs[k]}
                      className="mt-[3px] size-[20px] shrink-0 accent-deep"
                    />
                    <span className="flex flex-col">
                      <span className="type-web-body-strong text-ink">{PREF_LABELS[k].label}</span>
                      <span className="type-web-small text-muted">{PREF_LABELS[k].hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <button
                type="submit"
                className={buttonClass(params.unsubscribe ? 'text' : 'primary', 'self-start')}
              >
                Save my choices
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
