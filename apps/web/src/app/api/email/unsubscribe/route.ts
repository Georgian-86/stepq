import { unsubscribeAll, userFromToken } from '@/server/email/prefs';
import { loggable } from '@/server/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * One-click unsubscribe (RFC 8058): mail apps POST here from the List-Unsubscribe header.
 * A GET (someone opening the link) goes to the preferences page instead, so link scanners
 * can't unsubscribe anyone.
 */
export async function POST(req: Request) {
  const t = new URL(req.url).searchParams.get('t') ?? '';
  let userId: string;
  try {
    userId = userFromToken(t);
  } catch {
    return new Response('This link is not valid.', { status: 400 });
  }
  try {
    await unsubscribeAll(userId);
    return new Response('Unsubscribed.', { status: 200 });
  } catch (e) {
    console.error('unsubscribe', loggable(e));
    return new Response('Try again later.', { status: 500 });
  }
}

export function GET(req: Request) {
  const url = new URL(req.url);
  const t = url.searchParams.get('t') ?? '';
  return Response.redirect(
    new URL(`/email/preferences?t=${encodeURIComponent(t)}&unsubscribe=1`, url),
    303,
  );
}
