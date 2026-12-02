'use server';

import { revalidatePath } from 'next/cache';
import { asUser } from '@/server/admin/data';
import {
  HELP_STATUSES,
  moderatePost,
  setHelpStatus,
  type HelpStatus,
} from '@/server/admin/moderation';
import { adminUser } from '@/server/admin/session';
import { ApiError, loggable } from '@/server/errors';

export type ModState = { error?: string; done?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Runs one change as the signed-in user; Postgres checks they are an admin. */
async function run(
  what: string,
  fn: Parameters<typeof asUser>[1],
  done: string,
): Promise<ModState> {
  const user = await adminUser();
  if (!user) return { error: 'Your session has ended. Sign in again.' };
  try {
    await asUser(user, fn);
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message };
    console.error(what, loggable(e));
    return { error: 'Could not save. Try again in a minute.' };
  }
  revalidatePath('/admin/moderation');
  return { done };
}

/** Remove a reported post for good, or keep it and set its reports aside. */
export async function moderatePostAction(_prev: ModState, form: FormData): Promise<ModState> {
  const id = String(form.get('id') ?? '');
  const decision = String(form.get('decision') ?? '');
  if (!UUID.test(id)) return { error: 'Pick a post.' };
  if (decision !== 'remove' && decision !== 'keep') return { error: 'Pick Remove or Keep.' };
  return run(
    'moderate post',
    (c) => moderatePost(c, id, decision),
    decision === 'remove'
      ? 'Removed. Nobody sees it any more, its author included.'
      : 'Kept. Its reports are set aside and it shows in the feed again.',
  );
}

/** Mark a help message open, answered or closed. */
export async function helpStatusAction(_prev: ModState, form: FormData): Promise<ModState> {
  const id = String(form.get('id') ?? '');
  const status = String(form.get('status') ?? '');
  if (!UUID.test(id)) return { error: 'Pick a message.' };
  if (!(HELP_STATUSES as readonly string[]).includes(status)) return { error: 'Pick a status.' };
  return run('help status', (c) => setHelpStatus(c, id, status as HelpStatus), `Marked ${status}.`);
}
