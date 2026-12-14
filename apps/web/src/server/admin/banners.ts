import type { Client } from '../db';
import { ApiError } from '../errors';
import { proError } from './pro';
import {
  APP_SCREENS,
  BANNER_COLORS,
  BANNER_ICONS,
  LIMITS,
  type BannerColor,
  type BannerIcon,
} from '@/lib/banners';

export { APP_SCREENS, BANNER_COLORS, BANNER_ICONS, LIMITS, type BannerColor, type BannerIcon };

/**
 * Home banners: the swipeable banners on the app's Home screen (`app.home_banners`). Runs as
 * the signed-in admin (`asUser`): reads go through the table's policy (admins see every
 * banner, members only those switched on), writes through `app.admin_save_banner` and
 * `app.admin_delete_banner`, which refuse anyone who is not in `stepq.admins` and log each
 * change. Nothing here uses the service role.
 */

export type Banner = {
  id: string;
  position: number;
  label: string;
  title: string;
  subtitle: string;
  cta: string;
  link: string | null;
  color: BannerColor;
  icon: BannerIcon;
  active: boolean;
  updatedAt: string;
};

export type BannersData = { ready: false } | { ready: true; banners: Banner[] };

export type BannerInput = Omit<Banner, 'id' | 'updatedAt'> & { id: string | null };

/** Whether the app migration 20261214000000_home_banners.sql has been run. */
async function bannersReady(c: Client): Promise<boolean> {
  const { rows } = await c.query<{ ok: boolean }>(
    `select to_regclass('app.home_banners') is not null
        and to_regprocedure('app.admin_save_banner(uuid, integer, text, text, text, text, text, text, text, boolean)') is not null as ok`,
  );
  return rows[0]?.ok ?? false;
}

export async function readBanners(c: Client): Promise<BannersData> {
  if (!(await bannersReady(c))) return { ready: false };
  const { rows } = await c.query<Banner>(
    `select id, position, label, title, subtitle, cta, link, color, icon, active,
            updated_at as "updatedAt"
       from app.home_banners
      order by position, created_at`,
  );
  return { ready: true, banners: rows };
}

/**
 * Checks a banner from the form, the same way Postgres will, so the admin gets a plain
 * message. Returns the cleaned-up banner, or throws ApiError.
 */
export function parseBanner(form: FormData): BannerInput {
  const text = (k: string) => String(form.get(k) ?? '').trim();
  const id = text('id') || null;
  if (id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
    throw new ApiError('invalid-argument', 'Pick a banner.');
  const title = text('title');
  const label = text('label');
  const subtitle = text('subtitle');
  const cta = text('cta');
  if (!title) throw new ApiError('invalid-argument', 'Give the banner a title.');
  for (const [k, v] of Object.entries({ label, title, subtitle, cta }) as [
    keyof typeof LIMITS,
    string,
  ][]) {
    if (v.length > LIMITS[k])
      throw new ApiError(
        'invalid-argument',
        `Keep the ${k === 'cta' ? 'button text' : k} under ${LIMITS[k] + 1} characters.`,
      );
  }
  const link = linkFrom(text('linkKind'), text('linkUrl'), text('linkScreen'));
  const color = text('color');
  const icon = text('icon');
  if (!(BANNER_COLORS as readonly string[]).includes(color))
    throw new ApiError('invalid-argument', 'Pick a colour.');
  if (!(BANNER_ICONS as readonly string[]).includes(icon))
    throw new ApiError('invalid-argument', 'Pick an icon.');
  const position = Number.parseInt(text('position') || '0', 10);
  if (!Number.isFinite(position) || position < 0 || position > 999)
    throw new ApiError('invalid-argument', 'The order must be a number from 0 to 999.');
  return {
    id,
    position,
    label,
    title,
    subtitle,
    cta,
    link,
    color: color as BannerColor,
    icon: icon as BannerIcon,
    active: form.get('active') === 'on',
  };
}

/** The stored link for what the admin picked: nothing, a web page or an app screen. */
export function linkFrom(kind: string, url: string, screen: string): string | null {
  if (kind === 'web') {
    if (!/^https:\/\/\S+$/.test(url) || url.length > LIMITS.link)
      throw new ApiError('invalid-argument', 'The web link must start with https://');
    try {
      new URL(url);
    } catch {
      throw new ApiError('invalid-argument', 'That web link is not a valid address.');
    }
    return url;
  }
  if (kind === 'app') {
    if (!(screen in APP_SCREENS)) throw new ApiError('invalid-argument', 'Pick an app screen.');
    return `stepq://${screen}`;
  }
  return null;
}

export async function saveBanner(c: Client, b: BannerInput): Promise<string> {
  const { rows } = await c
    .query<{ id: string }>(
      'select app.admin_save_banner($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10) as id',
      [b.id, b.position, b.label, b.title, b.subtitle, b.cta, b.link, b.color, b.icon, b.active],
    )
    .catch(bannerError);
  return rows[0]!.id;
}

export async function deleteBanner(c: Client, id: string) {
  await c.query('select app.admin_delete_banner($1::uuid)', [id]).catch(bannerError);
}

function bannerError(e: unknown): never {
  const err = e as { code?: string; message?: string };
  if (err.code === 'P0002' || err.code === '22023' || err.code === '23514')
    throw new ApiError(
      'invalid-argument',
      err.code === '23514'
        ? 'Something in the banner is too long.'
        : (err.message ?? 'Check the banner.'),
    );
  return proError(e);
}
