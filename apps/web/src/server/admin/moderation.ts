import type { Client } from '../db';
import { ApiError } from '../errors';
import { proError } from './pro';

/**
 * The Moderation page: Community posts members reported, and the help messages they sent
 * from the app. Runs as the signed-in admin (`asUser`): reads go through the `admins_read`
 * policies and the admin-only `stepq.support_requests` view, writes through
 * `app.admin_moderate_post` and `app.admin_set_support_status`, which refuse anyone who is not
 * in `stepq.admins` and log each change. Nothing here uses the service role.
 */

export type ReportedPost = {
  id: string;
  status: string;
  body: string;
  kind: string;
  author: string;
  authorName: string;
  createdAt: string;
  reports: number;
  openReports: number;
  reasons: string | null;
  lastReportAt: string;
};

export type HelpMessage = {
  id: string;
  status: string;
  topic: string;
  message: string;
  name: string;
  username: string;
  email: string | null;
  platform: string | null;
  appVersion: string | null;
  createdAt: string;
};

export type ModerationData =
  | { ready: false }
  | { ready: true; reports: ReportedPost[]; help: HelpMessage[]; openHelp: number };

export { HELP_TOPIC_LABELS } from '@/lib/helpTopics';

export const HELP_STATUSES = ['open', 'answered', 'closed'] as const;
export type HelpStatus = (typeof HELP_STATUSES)[number];
export const HELP_FILTERS = ['open', 'all'] as const;

/** Whether the app migration 20261202000000_production_readiness.sql has been run. */
async function moderationReady(c: Client): Promise<boolean> {
  const { rows } = await c.query<{ ok: boolean }>(
    `select to_regprocedure('app.admin_moderate_post(uuid, text)') is not null
        and to_regclass('stepq.support_requests') is not null as ok`,
  );
  return rows[0]?.ok ?? false;
}

export async function readModeration(
  c: Client,
  opts: { help: (typeof HELP_FILTERS)[number] },
): Promise<ModerationData> {
  if (!(await moderationReady(c))) return { ready: false };
  // Posts with an open report first (the ones hidden or about to be), newest report first.
  const reports = (
    await c.query<ReportedPost>(
      `select p.id, p.status, p.body, p.kind, a.username as author, a.display_name as "authorName",
              p.created_at as "createdAt",
              count(r.*)::int as reports,
              count(r.*) filter (where p.reports_cleared_at is null or r.created_at > p.reports_cleared_at)::int as "openReports",
              string_agg(distinct nullif(r.reason, ''), ', ') as reasons,
              max(r.created_at) as "lastReportAt"
         from app.posts p
         join app.post_reports r on r.post_id = p.id
         join app.profiles a on a.id = p.author
        where p.status <> 'removed'
        group by p.id, a.username, a.display_name
       having count(r.*) filter (where p.reports_cleared_at is null or r.created_at > p.reports_cleared_at) > 0
        order by max(r.created_at) desc
        limit 100`,
    )
  ).rows;
  const help = (
    await c.query<HelpMessage>(
      `select id, status, topic, message, name, username, email, platform,
              app_version as "appVersion", created_at as "createdAt"
         from stepq.support_requests
        where $1 = 'all' or status = 'open'
        order by (status = 'open') desc, created_at desc
        limit 200`,
      [opts.help],
    )
  ).rows;
  const open = await c.query<{ n: number }>(
    `select count(*)::int as n from stepq.support_requests where status = 'open'`,
  );
  return { ready: true, reports, help, openHelp: open.rows[0]?.n ?? 0 };
}

export async function moderatePost(c: Client, id: string, action: 'remove' | 'keep') {
  await c.query('select app.admin_moderate_post($1::uuid, $2)', [id, action]).catch(modError);
}

/** The member's name, email and message, for an emailed reply (admins only, via the view). */
export async function helpMessageFor(
  c: Client,
  id: string,
): Promise<{ name: string; email: string | null; topic: string; message: string } | null> {
  const { rows } = await c.query<{
    name: string;
    email: string | null;
    topic: string;
    message: string;
  }>('select name, email, topic, message from stepq.support_requests where id = $1::uuid', [id]);
  return rows[0] ?? null;
}

export async function setHelpStatus(c: Client, id: string, status: HelpStatus) {
  await c.query('select app.admin_set_support_status($1::uuid, $2)', [id, status]).catch(modError);
}

function modError(e: unknown): never {
  const err = e as { code?: string; message?: string };
  if (err.code === 'P0002')
    throw new ApiError('invalid-argument', err.message ?? 'That no longer exists.');
  return proError(e);
}
