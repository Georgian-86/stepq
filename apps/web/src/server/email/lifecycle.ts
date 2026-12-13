import { firstName } from '@stepq/core';
import type { TemplateName } from '@stepq/emails';
import { ensureAdminSchema } from '../admin/data';
import { query, transaction, type Client } from '../db';
import { env } from '../env';
import { loggable } from '../errors';
import { queueMail } from '../mail';
import { indiaClock, streakBefore, type History } from '../push/deliver';
import { optOutFor } from './prefs';

/**
 * The automatic member emails (docs/emails/PLAN.md). /api/cron/email runs this every 15 minutes.
 * It reads the app's tables with the server's own connection, works out who is due which email,
 * claims each one in stepq.email_sends (so it goes out once, however often the job runs) and
 * queues it in stepq.mail, which Resend then sends.
 *
 * Guard rails, all enforced here:
 * - Nothing happens unless LIFECYCLE_EMAILS=on.
 * - Only events after the job first ran (stepq.email_meta.started_at) count, so turning it on
 *   never mails every existing member a welcome.
 * - Lifecycle (non-account) emails skip under-18s, respect stepq.email_prefs, carry one-click
 *   unsubscribe headers, and are capped at 1 a day and 3 a week per member.
 * - Each kind has a send window in India time; nothing lifecycle goes out at night.
 *
 * The Supabase Auth emails (confirm, reset, email change, password changed) are sent by
 * Supabase itself and are set up in its dashboard, not here.
 */

const IST = 'Asia/Kolkata';
const LIMIT = 500;
export const CAP_PER_DAY = 1;
export const CAP_PER_WEEK = 3;

// ---------------------------------------------------------------------------------------------
// Pure helpers (unit-tested)
// ---------------------------------------------------------------------------------------------

const at = (h: number, m = 0) => h * 60 + m;
/** Send windows, in minutes after India midnight: [from, to). */
export const WINDOWS = {
  anytime: [0, at(24)],
  daytime: [at(9), at(21)],
  morning: [at(8), at(11)],
  lateMorning: [at(9), at(12)],
  billing: [at(10), at(13)],
  evening: [at(18, 30), at(20, 30)],
} as const satisfies Record<string, readonly [number, number]>;
export type WindowName = keyof typeof WINDOWS;
export const inWindow = (minutes: number, w: WindowName) =>
  minutes >= WINDOWS[w][0] && minutes < WINDOWS[w][1];

export const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** 0 = Monday … 6 = Sunday, for an India date. */
export const weekday = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const parts = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return { y: y!, m: MONTHS[m! - 1]!, d: d! };
};

/** "17 – 23 Nov 2026", "27 Oct – 2 Nov 2026" or "29 Dec 2026 – 4 Jan 2027". */
export function weekLabel(start: string): string {
  const a = parts(start);
  const b = parts(addDays(start, 6));
  if (a.y !== b.y) return `${a.d} ${a.m} ${a.y} – ${b.d} ${b.m} ${b.y}`;
  if (a.m !== b.m) return `${a.d} ${a.m} – ${b.d} ${b.m} ${b.y}`;
  return `${a.d} – ${b.d} ${b.m} ${b.y}`;
}

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const dayName = (day: string) => DAY_NAMES[weekday(day)]!;

/** "28 Dec 2026" in India time. */
export const istDate = (d: Date) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);

/** "28 Nov 2026, 9:41 pm IST". */
export const istDateTime = (d: Date) =>
  `${istDate(d)}, ${new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(d)
    .replace(/\s?(am|pm)/i, (x) => ` ${x.trim().toLowerCase()}`)} IST`;

export const STREAK_MILESTONES = [7, 30, 100, 365];
export const LIFETIME_MILESTONES = [100_000, 1_000_000, 10_000_000];

/** The one milestone worth an email for yesterday, if any: streaks first, then totals. */
export function pickMilestone(x: {
  yesterday: number;
  bestBefore: number;
  totalThroughYesterday: number;
  totalBefore: number;
  streak: number;
}): { kind: 'streak' | 'lifetime' | 'first10k'; value: number } | null {
  if (STREAK_MILESTONES.includes(x.streak)) return { kind: 'streak', value: x.streak };
  const crossed = LIFETIME_MILESTONES.filter(
    (t) => x.totalBefore < t && x.totalThroughYesterday >= t,
  );
  if (crossed.length) return { kind: 'lifetime', value: crossed.at(-1)! };
  if (x.yesterday >= 10_000 && x.bestBefore < 10_000) return { kind: 'first10k', value: 10_000 };
  return null;
}

/** Billing-issue email stage by days since the App Store renewal failed: day 0, 3, 7. */
export const billingStage = (days: number) => (days >= 7 ? 'd7' : days >= 3 ? 'd3' : 'd0');

/** Win-back bucket by idle days: 14 (to 16) or 30 (to 32); anything else, none. */
export const winBackBucket = (idle: number) =>
  idle >= 14 && idle <= 16 ? 14 : idle >= 30 && idle <= 32 ? 30 : null;

/** Under the cap: at most CAP_PER_DAY lifecycle emails a day and CAP_PER_WEEK a week. */
export const underCap = (c: { day: number; week: number } | undefined) =>
  !c || (c.day < CAP_PER_DAY && c.week < CAP_PER_WEEK);

const name = (displayName: string | null | undefined) =>
  displayName ? firstName(displayName) : 'there';

// ---------------------------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------------------------

type Pref = 'tips' | 'weekly' | 'milestones' | 'social' | 'challenges';
type Send = {
  userId: string;
  kind: TemplateName;
  key: string;
  to: string;
  props: object;
  lifecycle: boolean;
};

class Run {
  sent: Record<string, number> = {};
  private caps = new Map<string, { day: number; week: number }>();
  constructor(
    readonly startedAt: Date,
    readonly today: string,
    readonly minutes: number,
  ) {}

  async loadCaps() {
    const { rows } = await query<{ user_id: string; day: number; week: number }>(
      `select user_id::text, count(*) filter (where created_at > now() - interval '24 hours')::int as day,
         count(*)::int as week
       from stepq.email_sends where lifecycle and created_at > now() - interval '7 days'
       group by user_id`,
    );
    for (const r of rows) this.caps.set(r.user_id, { day: r.day, week: r.week });
  }

  /** Claims and queues one email in `c`'s transaction. False if it was already sent or capped. */
  async sendWith(c: Client, s: Send): Promise<boolean> {
    if (s.lifecycle && !underCap(this.caps.get(s.userId))) return false;
    const claim = await c.query(
      `insert into stepq.email_sends (user_id, kind, key, lifecycle) values ($1, $2, $3, $4)
       on conflict do nothing`,
      [s.userId, s.kind, s.key, s.lifecycle],
    );
    if (!claim.rowCount) return false;
    const opt = s.lifecycle ? optOutFor(s.userId) : null;
    const mailId = await queueMail(c, {
      to: s.to,
      subject: '',
      template: s.kind,
      props: opt ? { ...s.props, ...opt.links } : s.props,
      headers: opt?.headers,
    });
    await c.query(
      `update stepq.email_sends set mail_id = $4 where user_id = $1 and kind = $2 and key = $3`,
      [s.userId, s.kind, s.key, mailId],
    );
    if (s.lifecycle) {
      const cur = this.caps.get(s.userId) ?? { day: 0, week: 0 };
      this.caps.set(s.userId, { day: cur.day + 1, week: cur.week + 1 });
    }
    this.sent[s.kind] = (this.sent[s.kind] ?? 0) + 1;
    return true;
  }

  send(s: Send) {
    return transaction((c) => this.sendWith(c, s));
  }
}

/**
 * Members with their sign-in email, age flag and email choices. `confirmed` also counts Google
 * and Apple sign-ups: those providers verified the address already, so they get the Welcome
 * email like email sign-ups even when Supabase left email_confirmed_at empty.
 */
const MEMBERS = `
  select p.id, p.display_name, p.username, p.daily_goal, p.created_at, p.plan, u.email,
    (u.email_confirmed_at is not null
      or coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ?| array['google', 'apple']
      or u.raw_app_meta_data ->> 'provider' in ('google', 'apple')) as confirmed,
    coalesce(p.birthdate > (current_date - interval '18 years')::date, false) as minor,
    pr.unsubscribed_all_at, pr.tips, pr.weekly, pr.milestones, pr.social, pr.challenges
  from app.profiles p
  join auth.users u on u.id = p.id
  left join stepq.email_prefs pr on pr.user_id = p.id
  where coalesce(u.email, '') <> ''`;

/** SQL: this member may get lifecycle email of kind `pref`. */
const gate = (pref: Pref) =>
  `(not m.minor and m.unsubscribed_all_at is null and coalesce(m.${pref}, true))`;

const notSent = (kind: TemplateName, key = '$KEY') =>
  `not exists (select 1 from stepq.email_sends s where s.user_id = m.id and s.kind = '${kind}'${
    key === '$KEY' ? '' : ` and s.key = ${key}`
  })`;

type Member = { id: string; display_name: string | null; email: string };

// ---------------------------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------------------------

type Has = Record<string, boolean>;
type Job = {
  kind: string;
  window: WindowName;
  /** Monday only. */
  monday?: boolean;
  needs: string[];
  run: (r: Run) => Promise<void>;
};

const jobs: Job[] = [
  // ---- Account (transactional) ----------------------------------------------------------
  {
    kind: 'accountDeleted',
    window: 'anytime',
    needs: ['app.deleted_accounts'],
    run: async (r) => {
      const { rows } = await query<{
        user_id: string;
        email: string;
        display_name: string | null;
        deleted_at: Date;
      }>(
        `select d.user_id, d.email, d.display_name, d.deleted_at from app.deleted_accounts d
         where d.deleted_at > $1 and d.deleted_at > now() - interval '2 days'
           and coalesce(d.email, '') <> ''
           and not exists (select 1 from stepq.email_sends s
             where s.user_id = d.user_id and s.kind = 'accountDeleted')
         limit ${LIMIT}`,
        [r.startedAt],
      );
      for (const d of rows) {
        await r.send({
          userId: d.user_id,
          kind: 'accountDeleted',
          key: 'once',
          to: d.email,
          lifecycle: false,
          props: { firstName: name(d.display_name), deletedAtIst: istDateTime(d.deleted_at) },
        });
      }
    },
  },
  {
    kind: 'parentConsentReminder',
    window: 'daytime',
    needs: ['app.parental_consents'],
    run: async (r) => {
      const { rows } = await query<{
        child_id: string;
        parent_name: string;
        parent_email: string;
        requested_at: Date;
        display_name: string;
      }>(
        `select c.child_id, c.parent_name, c.parent_email, c.requested_at, p.display_name
         from app.parental_consents c join app.profiles p on p.id = c.child_id
         where c.status = 'pending' and c.requested_at > $1
           and c.requested_at < now() - interval '4 days'
           and c.requested_at > now() - interval '6 days'
         limit ${LIMIT}`,
        [r.startedAt],
      );
      const { createHash, randomBytes } = await import('node:crypto');
      for (const c of rows) {
        const days = Math.floor((Date.now() - c.requested_at.getTime()) / 86_400_000);
        // Only the link's hash is stored, so the reminder carries a fresh link (the old one
        // stops working); the 7-day deadline still counts from the original request.
        const token = randomBytes(32).toString('base64url');
        await transaction(async (tx) => {
          const sent = await r.sendWith(tx, {
            userId: c.child_id,
            kind: 'parentConsentReminder',
            key: c.requested_at.toISOString(),
            to: c.parent_email,
            lifecycle: false,
            props: {
              parentName: firstName(c.parent_name),
              childName: firstName(c.display_name),
              consentUrl: `${env.siteUrl()}/parent-consent?token=${token}`,
              daysLeft: Math.max(1, 7 - days),
            },
          });
          if (sent) {
            await tx.query(
              `update app.parental_consents set token_hash = $2
               where child_id = $1 and status = 'pending'`,
              [c.child_id, createHash('sha256').update(token).digest('hex')],
            );
          }
        });
      }
    },
  },
  {
    kind: 'welcome',
    window: 'anytime',
    needs: ['app.profiles', 'app.parental_consents'],
    run: async (r) => {
      const { rows } = await query<Member & { daily_goal: number }>(
        `with m as (${MEMBERS})
         select m.id, m.display_name, m.email, m.daily_goal from m
         where m.created_at > $1 and m.created_at > now() - interval '3 days' and m.confirmed
           and (not m.minor or exists (select 1 from app.parental_consents c
             where c.child_id = m.id and c.status = 'granted'))
           and ${notSent('welcome')}
         limit ${LIMIT}`,
        [r.startedAt],
      );
      for (const m of rows) {
        await r.send({
          userId: m.id,
          kind: 'welcome',
          key: 'once',
          to: m.email,
          lifecycle: false,
          props: {
            firstName: name(m.display_name),
            dailyGoal: m.daily_goal,
            openAppUrl: env.appUrl(),
          },
        });
      }
    },
  },
  {
    // Welcome to Pro, Pro ended and QRun host approved: compares each member's plan and host
    // flag with the last ones seen (stepq.email_state) and emails on a change.
    kind: 'planChanges',
    window: 'anytime',
    needs: ['app.profiles', 'col:app.profiles.qrun_host', 'col:app.profiles.pro_source'],
    run: async (r) => {
      await query(
        `insert into stepq.email_state (user_id, plan, qrun_host)
         select p.id,
           case when p.created_at > $1 then 'free' else p.plan end,
           case when p.created_at > $1 then false else p.qrun_host end
         from app.profiles p
         on conflict (user_id) do nothing`,
        [r.startedAt],
      );
      const store = await hasTable('app.store_subscriptions');
      const { rows } = await query<
        Member & {
          plan: string;
          was_plan: string;
          qrun_host: boolean;
          was_host: boolean;
          pro_source: string | null;
          pro_since: Date | null;
          renews_at: Date | null;
        }
      >(
        `with m as (${MEMBERS})
         select m.id, m.display_name, m.email, m.plan, s.plan as was_plan, p.qrun_host,
           s.qrun_host as was_host, p.pro_source, p.pro_since,
           ${
             store
               ? `(select max(ss.expires_at) from app.store_subscriptions ss
                   where ss.user_id = m.id and ss.auto_renew and ss.revoked_at is null
                     and ss.expires_at > now())`
               : 'null::timestamptz'
           } as renews_at
         from m join stepq.email_state s on s.user_id = m.id join app.profiles p on p.id = m.id
         where s.plan <> m.plan or s.qrun_host <> p.qrun_host
         limit ${LIMIT}`,
      );
      for (const m of rows) {
        await transaction(async (c) => {
          await c.query(
            `update stepq.email_state set plan = $2, qrun_host = $3, updated_at = now()
             where user_id = $1`,
            [m.id, m.plan, m.qrun_host],
          );
          const base = { userId: m.id, to: m.email, lifecycle: false };
          if (m.was_plan !== 'pro' && m.plan === 'pro') {
            await r.sendWith(c, {
              ...base,
              kind: 'welcomePro',
              key: (m.pro_since ?? new Date()).toISOString().slice(0, 10),
              props: {
                firstName: name(m.display_name),
                source: m.pro_source === 'app_store' ? 'app_store' : 'admin',
                ...(m.pro_source === 'app_store' && m.renews_at
                  ? { renewsOn: istDate(m.renews_at) }
                  : {}),
                openAppUrl: env.appUrl(),
              },
            });
          } else if (m.was_plan === 'pro' && m.plan !== 'pro') {
            await r.sendWith(c, {
              ...base,
              kind: 'proEnded',
              key: r.today,
              props: {
                firstName: name(m.display_name),
                endedOn: istDate(new Date()),
                comeBackUrl: env.appUrl(),
              },
            });
          }
          if (!m.was_host && m.qrun_host) {
            await r.sendWith(c, {
              ...base,
              kind: 'qrunHostApproved',
              key: 'once',
              props: { firstName: name(m.display_name), postQrunUrl: env.appUrl() },
            });
          }
        });
      }
    },
  },
  {
    kind: 'proBillingIssue',
    window: 'daytime',
    needs: ['app.store_subscriptions'],
    run: async (r) => {
      // App Store subscriptions that lapsed while still set to renew: Apple is retrying the
      // payment (billing retry). Two hours' grace so a renewal the webhook hasn't recorded
      // yet is not mistaken for a failure.
      const { rows } = await query<
        Member & { original_transaction_id: string; expires_at: Date; days: number }
      >(
        `with m as (${MEMBERS})
         select m.id, m.display_name, m.email, ss.original_transaction_id, ss.expires_at,
           floor(extract(epoch from now() - ss.expires_at) / 86400)::int as days
         from app.store_subscriptions ss join m on m.id = ss.user_id
         where ss.auto_renew and ss.revoked_at is null and ss.environment = 'Production'
           and ss.expires_at < now() - interval '2 hours'
           and ss.expires_at > now() - interval '8 days' and ss.expires_at > $1
           and not exists (select 1 from app.store_subscriptions s2
             where s2.user_id = ss.user_id and s2.revoked_at is null and s2.expires_at > now())
         limit ${LIMIT}`,
        [r.startedAt],
      );
      for (const m of rows) {
        await r.send({
          userId: m.id,
          kind: 'proBillingIssue',
          key: `${m.original_transaction_id}:${m.expires_at.toISOString().slice(0, 10)}:${billingStage(m.days)}`,
          to: m.email,
          lifecycle: false,
          props: {
            firstName: name(m.display_name),
            manageUrl: 'https://apps.apple.com/account/subscriptions',
          },
        });
      }
    },
  },
  {
    kind: 'proRenewalReminder',
    window: 'billing',
    needs: ['app.store_subscriptions'],
    run: async (r) => {
      const { rows } = await query<Member & { original_transaction_id: string; expires_at: Date }>(
        `with m as (${MEMBERS})
         select m.id, m.display_name, m.email, ss.original_transaction_id, ss.expires_at
         from app.store_subscriptions ss join m on m.id = ss.user_id
         where ss.auto_renew and ss.revoked_at is null and ss.environment = 'Production'
           and (ss.product_id ilike '%year%' or ss.product_id ilike '%annual%')
           and ss.expires_at between now() + interval '6 days' and now() + interval '8 days'
         limit ${LIMIT}`,
      );
      for (const m of rows) {
        await r.send({
          userId: m.id,
          kind: 'proRenewalReminder',
          key: `${m.original_transaction_id}:${m.expires_at.toISOString().slice(0, 10)}`,
          to: m.email,
          lifecycle: false,
          props: {
            firstName: name(m.display_name),
            renewsOn: istDate(m.expires_at),
            planLabel: 'StepQ Pro yearly plan',
            manageUrl: 'https://apps.apple.com/account/subscriptions',
          },
        });
      }
    },
  },

  // ---- Lifecycle, most important first (the cap keeps the first one each day) ------------
  {
    kind: 'weeklySummary',
    window: 'morning',
    monday: true,
    needs: ['app.daily_steps', 'app.friendships'],
    run: async (r) => {
      const start = addDays(r.today, -7);
      const { rows } = await query<
        Member & {
          plan: string;
          daily_goal: number;
          created_at: Date;
          total: number;
          goal_days: number;
          best: number;
          best_day: string;
          prev_total: number | null;
        }
      >(
        `with m as (${MEMBERS}),
         w as (
           select d.user_id, sum(d.steps)::int as total, max(d.steps)::int as best,
             count(*) filter (where d.steps >= p.daily_goal)::int as goal_days
           from app.daily_steps d join app.profiles p on p.id = d.user_id
           where d.day between $1::date and $1::date + 6
           group by d.user_id)
         select m.id, m.display_name, m.email, m.plan, m.daily_goal, m.created_at, w.total,
           w.goal_days, w.best,
           (select to_char(d.day, 'YYYY-MM-DD') from app.daily_steps d
             where d.user_id = m.id and d.day between $1::date and $1::date + 6
             order by d.steps desc, d.day limit 1) as best_day,
           (select sum(d.steps) from app.daily_steps d
             where d.user_id = m.id and d.day between $1::date - 7 and $1::date - 1)::int as prev_total
         from m join w on w.user_id = m.id
         where w.total > 0 and m.created_at < now() - interval '5 days' and ${gate('weekly')}
           and ${notSent('weeklySummary', '$1::text')}
         limit ${LIMIT}`,
        [start],
      );
      if (!rows.length) return;
      const ids = rows.map((x) => x.id);
      const history = await histories(ids, r.today, 400);
      const { rows: friends } = await query<{ user_id: string; total: number }>(
        `with fr as (
           select requester as a, addressee as b from app.friendships where status = 'accepted'
           union all
           select addressee, requester from app.friendships where status = 'accepted')
         select fr.a::text as user_id, coalesce((select sum(d.steps) from app.daily_steps d
           where d.user_id = fr.b and d.day between $1::date and $1::date + 6), 0)::int as total
         from fr where fr.a = any($2)`,
        [start, ids],
      );
      const friendTotals = new Map<string, number[]>();
      for (const f of friends) {
        friendTotals.set(f.user_id, [...(friendTotals.get(f.user_id) ?? []), f.total]);
      }
      for (const m of rows) {
        const prev = m.prev_total ?? 0;
        const others = friendTotals.get(m.id) ?? [];
        const newThisWeek = m.created_at.getTime() > Date.parse(`${start}T00:00:00+05:30`);
        await r.send({
          userId: m.id,
          kind: 'weeklySummary',
          key: start,
          to: m.email,
          lifecycle: true,
          props: {
            firstName: name(m.display_name),
            weekLabel: weekLabel(start),
            totalSteps: m.total,
            avgSteps: Math.round(m.total / 7),
            goalDays: m.goal_days,
            streakDays: streakBefore(r.today, m.daily_goal, history.get(m.id) ?? []),
            ...(prev > 0 && !newThisWeek ? { changePct: ((m.total - prev) / prev) * 100 } : {}),
            bestDayLabel: dayName(m.best_day),
            bestDaySteps: m.best,
            ...(others.length
              ? {
                  friendRank: {
                    rank: 1 + others.filter((t) => t > m.total).length,
                    of: others.length + 1,
                  },
                }
              : {}),
            openAppUrl: env.appUrl(),
            isPro: m.plan === 'pro',
          },
        });
      }
    },
  },
  {
    kind: 'challengeResult',
    window: 'lateMorning',
    needs: ['app.challenges', 'app.challenge_entries', 'app.daily_steps'],
    run: async (r) => {
      // Steps in the challenge's India-time days, ranked among everyone who joined.
      const { rows } = await query<
        Member & { challenge_id: string; title: string; steps: number; rnk: number; n: number }
      >(
        `with m as (${MEMBERS}),
         ch as (
           select id, title, (starts_at at time zone '${IST}')::date as first_day,
             ((ends_at - interval '1 second') at time zone '${IST}')::date as last_day
           from app.challenges
           where ends_at < now() and ends_at > now() - interval '2 days' and ends_at > $1),
         tot as (
           select e.challenge_id, e.user_id, coalesce(sum(d.steps), 0)::int as steps
           from app.challenge_entries e join ch on ch.id = e.challenge_id
           left join app.daily_steps d on d.user_id = e.user_id
             and d.day between ch.first_day and ch.last_day
           group by e.challenge_id, e.user_id),
         ranked as (
           select tot.*, rank() over (partition by challenge_id order by steps desc)::int as rnk,
             count(*) over (partition by challenge_id)::int as n
           from tot)
         select m.id, m.display_name, m.email, ranked.challenge_id, ch.title, ranked.steps,
           ranked.rnk, ranked.n
         from ranked join ch on ch.id = ranked.challenge_id join m on m.id = ranked.user_id
         where ranked.steps > 0 and ${gate('challenges')}
           and ${notSent('challengeResult', 'ranked.challenge_id::text')}
         limit ${LIMIT}`,
        [r.startedAt],
      );
      if (!rows.length) return;
      const { rows: next } = await query<{ title: string }>(
        `select title from app.challenges where starts_at <= now() + interval '1 day'
           and ends_at > now() order by starts_at desc limit 1`,
      );
      for (const m of rows) {
        await r.send({
          userId: m.id,
          kind: 'challengeResult',
          key: m.challenge_id,
          to: m.email,
          lifecycle: true,
          props: {
            firstName: name(m.display_name),
            challengeName: m.title,
            rank: m.rnk,
            participants: m.n,
            steps: m.steps,
            resultsUrl: env.appUrl(),
            ...(next[0] && next[0].title !== m.title ? { nextChallengeName: next[0].title } : {}),
          },
        });
      }
    },
  },
  {
    kind: 'milestone',
    window: 'morning',
    needs: ['app.daily_steps'],
    run: async (r) => {
      const { rows } = await query<
        Member & {
          daily_goal: number;
          yday: number;
          best_before: number;
          through_yday: string;
          through_before: string;
        }
      >(
        `with m as (${MEMBERS})
         select m.id, m.display_name, m.email, m.daily_goal,
           coalesce(max(d.steps) filter (where d.day = $1::date - 1), 0)::int as yday,
           coalesce(max(d.steps) filter (where d.day < $1::date - 1), 0)::int as best_before,
           coalesce(sum(d.steps) filter (where d.day < $1::date), 0)::bigint as through_yday,
           coalesce(sum(d.steps) filter (where d.day < $1::date - 1), 0)::bigint as through_before
         from m join app.daily_steps d on d.user_id = m.id
         where ${gate('milestones')}
           and exists (select 1 from app.daily_steps y
             where y.user_id = m.id and y.day = $1::date - 1 and y.steps > 0)
           and not exists (select 1 from stepq.email_sends s where s.user_id = m.id
             and s.kind = 'milestone' and s.created_at > now() - interval '3 days')
         group by m.id, m.display_name, m.email, m.daily_goal
         limit ${LIMIT}`,
        [r.today],
      );
      if (!rows.length) return;
      const history = await histories(
        rows.filter((x) => x.yday >= x.daily_goal).map((x) => x.id),
        r.today,
        400,
      );
      for (const m of rows) {
        const pick = pickMilestone({
          yesterday: m.yday,
          bestBefore: m.best_before,
          totalThroughYesterday: Number(m.through_yday),
          totalBefore: Number(m.through_before),
          streak: streakBefore(r.today, m.daily_goal, history.get(m.id) ?? []),
        });
        if (!pick) continue;
        await r.send({
          userId: m.id,
          kind: 'milestone',
          key: `${pick.kind}:${pick.value}`,
          to: m.email,
          lifecycle: true,
          props: {
            firstName: name(m.display_name),
            kind: pick.kind,
            value: pick.value,
            shareUrl: env.appUrl(),
          },
        });
      }
    },
  },
  {
    kind: 'friendRequest',
    window: 'daytime',
    needs: ['app.friendships'],
    run: async (r) => {
      const { rows } = await query<
        Member & { requester: string; from_name: string; from_username: string; pending: number }
      >(
        `with m as (${MEMBERS})
         select m.id, m.display_name, m.email, f.requester::text, rp.display_name as from_name,
           rp.username as from_username,
           (select count(*) from app.friendships f2
             where f2.addressee = m.id and f2.status = 'pending')::int as pending
         from app.friendships f join m on m.id = f.addressee
         join app.profiles rp on rp.id = f.requester
         where f.status = 'pending' and f.created_at > $1
           and f.created_at < now() - interval '24 hours'
           and f.created_at > now() - interval '7 days'
           and ${gate('social')}
           and not exists (select 1 from stepq.email_sends s
             where s.user_id = m.id and s.kind = 'friendRequest'
               and (s.key = f.requester::text or s.created_at > now() - interval '20 hours'))
         order by f.created_at desc
         limit ${LIMIT}`,
        [r.startedAt],
      );
      const seen = new Set<string>();
      for (const m of rows) {
        if (seen.has(m.id)) continue; // one a day: the newest request, with a count of the rest
        seen.add(m.id);
        await r.send({
          userId: m.id,
          kind: 'friendRequest',
          key: m.requester,
          to: m.email,
          lifecycle: true,
          props: {
            firstName: name(m.display_name),
            fromName: m.from_name,
            fromUsername: m.from_username,
            othersWaiting: Math.max(0, m.pending - 1),
            acceptUrl: env.appUrl(),
          },
        });
      }
    },
  },
  {
    kind: 'connectSteps',
    window: 'evening',
    needs: ['app.daily_steps', 'app.push_tokens'],
    run: async (r) => {
      const { rows } = await query<Member & { platform: string }>(
        `with m as (${MEMBERS})
         select m.id, m.display_name, m.email,
           coalesce((select t.platform from app.push_tokens t where t.user_id = m.id
             order by t.updated_at desc limit 1), 'android') as platform
         from m
         where m.created_at > $1 and m.created_at < now() - interval '20 hours'
           and m.created_at > now() - interval '72 hours' and ${gate('tips')}
           and not exists (select 1 from app.daily_steps d where d.user_id = m.id and d.steps > 0)
           and ${notSent('connectSteps')}
         limit ${LIMIT}`,
        [r.startedAt],
      );
      for (const m of rows) {
        await r.send({
          userId: m.id,
          kind: 'connectSteps',
          key: 'once',
          to: m.email,
          lifecycle: true,
          props: {
            firstName: name(m.display_name),
            platform: m.platform === 'ios' ? 'ios' : 'android',
            connectUrl: env.appUrl(),
          },
        });
      }
    },
  },
  {
    kind: 'findFriends',
    window: 'evening',
    needs: ['app.friendships'],
    run: async (r) => {
      const { rows } = await query<Member & { username: string }>(
        `with m as (${MEMBERS})
         select m.id, m.display_name, m.email, m.username from m
         where m.created_at > $1 and m.created_at < now() - interval '68 hours'
           and m.created_at > now() - interval '6 days' and ${gate('tips')}
           and not exists (select 1 from app.friendships f
             where f.requester = m.id or f.addressee = m.id)
           and ${notSent('findFriends')}
         limit ${LIMIT}`,
        [r.startedAt],
      );
      for (const m of rows) {
        await r.send({
          userId: m.id,
          kind: 'findFriends',
          key: 'once',
          to: m.email,
          lifecycle: true,
          props: { firstName: name(m.display_name), username: m.username, inviteUrl: env.appUrl() },
        });
      }
    },
  },
  {
    kind: 'winBack',
    window: 'evening',
    needs: ['app.daily_steps', 'app.friendships'],
    run: async (r) => {
      const { rows } = await query<
        Member & { daily_goal: number; since: string; idle: number; friends_walking: number }
      >(
        `with m as (${MEMBERS}),
         last as (select user_id, max(day) as last_day from app.daily_steps
           where steps > 0 group by user_id),
         x as (
           select m.*, coalesce(l.last_day, (m.created_at at time zone '${IST}')::date) as since
           from m left join last l on l.user_id = m.id)
         select m.id, m.display_name, m.email, m.daily_goal,
           to_char(m.since, 'YYYY-MM-DD') as since, ($1::date - m.since)::int as idle,
           (select count(*) from app.friendships f
             where f.status = 'accepted' and (f.requester = m.id or f.addressee = m.id)
               and exists (select 1 from app.daily_steps d
                 where d.user_id = case when f.requester = m.id then f.addressee else f.requester end
                   and d.day > $1::date - 7 and d.steps > 0))::int as friends_walking
         from x as m
         where m.created_at < now() - interval '14 days' and ${gate('tips')}
           and ($1::date - m.since) in (14, 15, 16, 30, 31, 32)
         limit ${LIMIT}`,
        [r.today],
      );
      for (const m of rows) {
        const bucket = winBackBucket(m.idle);
        if (!bucket) continue;
        await r.send({
          userId: m.id,
          kind: 'winBack',
          key: `${bucket}:${m.since}`,
          to: m.email,
          lifecycle: true,
          props: {
            firstName: name(m.display_name),
            daysAway: m.idle,
            friendsWalking: m.friends_walking,
            dailyGoal: m.daily_goal,
            openAppUrl: env.appUrl(),
          },
        });
      }
    },
  },
];

async function histories(ids: string[], today: string, days: number) {
  const map = new Map<string, History>();
  if (!ids.length) return map;
  const { rows } = await query<{ user_id: string; day: string; steps: number }>(
    `select user_id::text, to_char(day, 'YYYY-MM-DD') as day, steps from app.daily_steps
     where user_id = any($1) and day >= $2::date - $3::int and day < $2::date`,
    [ids, today, days],
  );
  for (const h of rows) map.set(h.user_id, [...(map.get(h.user_id) ?? []), h]);
  return map;
}

async function hasTable(t: string) {
  const { rows } = await query<{ ok: boolean }>('select to_regclass($1) is not null as ok', [t]);
  return Boolean(rows[0]?.ok);
}

async function has(needs: string[], cache: Has): Promise<boolean> {
  for (const n of needs) {
    if (!(n in cache)) {
      if (n.startsWith('col:')) {
        const [schema, table, column] = n.slice(4).split('.');
        const { rows } = await query<{ ok: boolean }>(
          `select exists (select 1 from information_schema.columns
             where table_schema = $1 and table_name = $2 and column_name = $3) as ok`,
          [schema, table, column],
        );
        cache[n] = Boolean(rows[0]?.ok);
      } else {
        cache[n] = await hasTable(n);
      }
    }
    if (!cache[n]) return false;
  }
  return true;
}

/** Which jobs run at `now` (India time). Exported for tests. */
export function dueJobs(now: Date): string[] {
  const { minutes, day } = indiaClock(now);
  return jobs
    .filter((j) => inWindow(minutes, j.window) && (!j.monday || weekday(day) === 0))
    .map((j) => j.kind);
}

export type LifecycleResult =
  { enabled: false } | { enabled: true; sent: Record<string, number>; errors: string[] };

/** Queues every member email due at `now`. Safe to run as often as you like. */
export async function runLifecycleEmails(now = new Date()): Promise<LifecycleResult> {
  if (env.lifecycleEmails() !== 'on') return { enabled: false };
  await ensureAdminSchema();
  const base: Has = {};
  if (!(await has(['app.profiles', 'auth.users'], base))) {
    return { enabled: true, sent: {}, errors: ['The app’s tables are not set up yet.'] };
  }
  const { rows } = await query<{ started_at: Date }>(
    `insert into stepq.email_meta (id) values (1) on conflict (id) do update set id = 1
     returning started_at`,
  );
  const { minutes, day } = indiaClock(now);
  const run = new Run(rows[0]!.started_at, day, minutes);
  await run.loadCaps();
  const due = new Set(dueJobs(now));
  const errors: string[] = [];
  for (const job of jobs) {
    if (!due.has(job.kind) || !(await has(job.needs, base))) continue;
    try {
      await job.run(run);
    } catch (e) {
      console.error('lifecycle email job', job.kind, loggable(e));
      errors.push(`${job.kind}: ${loggable(e).message.slice(0, 200)}`);
    }
  }
  return { enabled: true, sent: run.sent, errors };
}
