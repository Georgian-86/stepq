import { PREF_KEYS, savePrefs, userFromToken, type Prefs } from '@/server/email/prefs';
import { loggable } from '@/server/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Saves the form on /email/preferences (works without JavaScript), then shows it again. */
export async function POST(req: Request) {
  const form = await req.formData();
  const t = String(form.get('t') ?? '');
  let userId: string;
  try {
    userId = userFromToken(t);
  } catch {
    return new Response('This link is not valid.', { status: 400 });
  }
  const all = form.get('all') === 'off';
  const prefs = Object.fromEntries(
    PREF_KEYS.map((k) => [k, !all && form.get(k) === 'on']),
  ) as Prefs;
  prefs.unsubscribedAll = all;
  try {
    await savePrefs(userId, prefs);
  } catch (e) {
    console.error('email preferences', loggable(e));
    return new Response('Try again later.', { status: 500 });
  }
  return Response.redirect(
    new URL(`/email/preferences?t=${encodeURIComponent(t)}&saved=1`, req.url),
    303,
  );
}
