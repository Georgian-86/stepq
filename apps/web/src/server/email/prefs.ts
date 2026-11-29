import { ensureAdminSchema } from '../admin/data';
import { query } from '../db';
import { env } from '../env';
import { signToken, verifyToken } from '../signedToken';

/** The switches a member can turn off. Account emails have none: they always go out. */
export const PREF_KEYS = ['tips', 'weekly', 'milestones', 'social', 'challenges'] as const;
export type PrefKey = (typeof PREF_KEYS)[number];
export type Prefs = Record<PrefKey, boolean> & { unsubscribedAll: boolean };

export const PREF_LABELS: Record<PrefKey, { label: string; hint: string }> = {
  tips: {
    label: 'Tips and reminders',
    hint: 'Help getting started, and a nudge if you stop walking.',
  },
  weekly: { label: 'Weekly summary', hint: 'Your steps, goal days and streak, every Monday.' },
  milestones: { label: 'Milestones', hint: 'Your first 10K day, big streaks and step totals.' },
  social: { label: 'Friend requests', hint: 'When someone wants to be your friend.' },
  challenges: { label: 'Challenge results', hint: 'How you did when a challenge ends.' },
};

const DEFAULTS: Prefs = {
  tips: true,
  weekly: true,
  milestones: true,
  social: true,
  challenges: true,
  unsubscribedAll: false,
};

/** Emailed links stay valid for 2 years; a member's id is all they carry. */
const LINK_MS = 2 * 365 * 86_400_000;

export const emailToken = (userId: string) =>
  signToken({ k: 'email', id: userId, exp: Date.now() + LINK_MS });

/** Throws ApiError('permission-denied') when the token is forged or expired. */
export const userFromToken = (token: string) => verifyToken(token, 'email').id;

/** Footer links and one-click unsubscribe headers (RFC 8058) for a member's lifecycle email. */
export function optOutFor(userId: string) {
  const t = encodeURIComponent(emailToken(userId));
  const site = env.siteUrl();
  const oneClick = `${site}/api/email/unsubscribe?t=${t}`;
  return {
    links: {
      unsubscribeUrl: `${site}/email/preferences?t=${t}&unsubscribe=1`,
      preferencesUrl: `${site}/email/preferences?t=${t}`,
    },
    headers: {
      'List-Unsubscribe': `<${oneClick}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}

type Row = Record<PrefKey, boolean> & { unsubscribed_all_at: Date | null };

export async function getPrefs(userId: string): Promise<Prefs> {
  await ensureAdminSchema();
  const { rows } = await query<Row>(
    `select tips, weekly, milestones, social, challenges, unsubscribed_all_at
     from stepq.email_prefs where user_id = $1`,
    [userId],
  );
  const r = rows[0];
  if (!r) return { ...DEFAULTS };
  return {
    tips: r.tips,
    weekly: r.weekly,
    milestones: r.milestones,
    social: r.social,
    challenges: r.challenges,
    unsubscribedAll: Boolean(r.unsubscribed_all_at),
  };
}

export async function savePrefs(userId: string, p: Prefs): Promise<void> {
  await ensureAdminSchema();
  await query(
    `insert into stepq.email_prefs (user_id, tips, weekly, milestones, social, challenges,
       unsubscribed_all_at, updated_at)
     values ($1, $2, $3, $4, $5, $6, case when $7 then now() end, now())
     on conflict (user_id) do update set tips = $2, weekly = $3, milestones = $4, social = $5,
       challenges = $6,
       unsubscribed_all_at = case when $7
         then coalesce(stepq.email_prefs.unsubscribed_all_at, now()) end,
       updated_at = now()`,
    [userId, p.tips, p.weekly, p.milestones, p.social, p.challenges, p.unsubscribedAll],
  );
}

export async function unsubscribeAll(userId: string): Promise<void> {
  await ensureAdminSchema();
  await query(
    `insert into stepq.email_prefs (user_id, unsubscribed_all_at) values ($1, now())
     on conflict (user_id) do update set
       unsubscribed_all_at = coalesce(stepq.email_prefs.unsubscribed_all_at, now()),
       updated_at = now()`,
    [userId],
  );
}
