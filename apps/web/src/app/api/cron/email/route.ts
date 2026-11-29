import { timingSafeEqual } from 'node:crypto';
import { runLifecycleEmails } from '@/server/email/lifecycle';
import { parseTestRecipients, queueTestEmails } from '@/server/email/testSend';
import { env } from '@/server/env';
import { loggable } from '@/server/errors';
import { deliverPendingMail } from '@/server/mail';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorised(req: Request): boolean {
  const secret = env.cronSecret();
  if (!secret) return false;
  const given = Buffer.from(req.headers.get('authorization') ?? '');
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

/**
 * GET /api/cron/email, called every 15 minutes by .github/workflows/email-cron.yml with
 * `Authorization: Bearer $CRON_SECRET`: queues the member emails that are due (only when
 * LIFECYCLE_EMAILS=on), then sends queued mail. Anyone else gets a 404.
 *
 * `?test=a@x.com,b@y.com` instead sends one sample of every member email to those addresses
 * (the workflow's "Run workflow" button asks for them).
 */
export async function GET(req: Request) {
  if (!authorised(req)) return new Response('Not found', { status: 404 });
  const test = new URL(req.url).searchParams.get('test');
  if (test !== null) {
    let to: string[];
    try {
      to = parseTestRecipients(test);
    } catch (e) {
      return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
    }
    try {
      const queued = await queueTestEmails(to);
      // Up to 5 × 20: send what fits now; the rest goes on the next runs.
      const delivered = await deliverPendingMail(50);
      return Response.json({ ok: true, test: true, queued, delivered });
    } catch (e) {
      console.error('test emails', loggable(e));
      return Response.json({ ok: false }, { status: 500 });
    }
  }
  try {
    const result = await runLifecycleEmails();
    const delivered = await deliverPendingMail(40);
    return Response.json({ ok: true, ...result, delivered });
  } catch (e) {
    console.error('email cron', loggable(e));
    return Response.json({ ok: false }, { status: 500 });
  }
}

export const POST = GET;
