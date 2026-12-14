'use server';

import { revalidatePath } from 'next/cache';
import { asUser } from '@/server/admin/data';
import { deleteBanner, parseBanner, saveBanner } from '@/server/admin/banners';
import { adminUser } from '@/server/admin/session';
import { ApiError, loggable } from '@/server/errors';

export type BannerState = { error?: string; done?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Runs one change as the signed-in user; Postgres checks they are an admin. */
async function run(
  what: string,
  fn: Parameters<typeof asUser>[1],
  done: string,
): Promise<BannerState> {
  const user = await adminUser();
  if (!user) return { error: 'Your session has ended. Sign in again.' };
  try {
    await asUser(user, fn);
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message };
    console.error(what, loggable(e));
    return { error: 'Could not save. Try again in a minute.' };
  }
  revalidatePath('/admin/banners');
  return { done };
}

/** Adds a banner (no id) or saves changes to one. */
export async function saveBannerAction(_prev: BannerState, form: FormData): Promise<BannerState> {
  let banner;
  try {
    banner = parseBanner(form);
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message };
    throw e;
  }
  return run(
    'save banner',
    (c) => saveBanner(c, banner),
    banner.id
      ? 'Saved. The app shows it the next time Home opens.'
      : 'Added. The app shows it the next time Home opens.',
  );
}

export async function deleteBannerAction(_prev: BannerState, form: FormData): Promise<BannerState> {
  const id = String(form.get('id') ?? '');
  if (!UUID.test(id)) return { error: 'Pick a banner.' };
  return run('delete banner', (c) => deleteBanner(c, id), 'Deleted.');
}
