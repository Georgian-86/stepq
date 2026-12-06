import { query } from '@/server/db';
import { ApiError } from '@/server/errors';
import { clientIp, errorResponse } from '@/server/http';
import { enforceRateLimit } from '@/server/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERSION = /^\d{4}-\d{2}-\d{2}$/;

/**
 * POST /api/consent `{ id, choice: 'accepted' | 'declined', version, source: 'banner' |
 * 'settings', path }`: records one cookie consent choice as proof of consent. `id` is a random
 * id the browser made for itself, so later changes of mind are linked to the first answer. No
 * cookie, IP address or user agent is stored. Answers 204, or 400 for a malformed body.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const id = body?.id;
    const choice = body?.choice;
    const version = body?.version;
    const source = body?.source;
    const path =
      typeof body?.path === 'string' ? body.path.trim().split('?')[0]!.slice(0, 200) : '';
    if (
      typeof id !== 'string' ||
      !UUID.test(id) ||
      (choice !== 'accepted' && choice !== 'declined') ||
      typeof version !== 'string' ||
      !VERSION.test(version) ||
      (source !== 'banner' && source !== 'settings')
    ) {
      return new Response(null, { status: 400 });
    }
    await enforceRateLimit(clientIp(req.headers), 'consent', 30, 600);
    await query(
      `insert into stepq.cookie_consents (consent_id, choice, policy_version, source, path)
       values ($1, $2, $3, $4, $5)`,
      [id.toLowerCase(), choice, version, source, path.startsWith('/') ? path : null],
    );
    return new Response(null, { status: 204 });
  } catch (e) {
    if (e instanceof ApiError && e.code === 'resource-exhausted') {
      return new Response(null, { status: 429 });
    }
    return errorResponse(e);
  }
}
