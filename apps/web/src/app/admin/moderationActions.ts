'use server';

import { firstName } from '@stepq/core';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { asUser } from '@/server/admin/data';
import {
  HELP_STATUSES,
  HELP_TOPIC_LABELS,
  helpMessageFor,
  moderatePost,
  setHelpStatus,
  type HelpStatus,
} from '@/server/admin/moderation';
import { adminUser } from '@/server/admin/session';
import { transaction } from '@/server/db';
import { env } from '@/server/env';
import { ApiError, loggable } from '@/server/errors';
import { deliverPendingMail, queueMail } from '@/server/mail';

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

/**
 * Emails the member a reply from the dashboard (from StepQ, with replies going to the
 * founder's inbox) and marks the message answered.
 */
export async function helpReplyAction(_prev: ModState, form: FormData): Promise<ModState> {
  const id = String(form.get('id') ?? '');
  const reply = String(form.get('reply') ?? '').trim();
  if (!UUID.test(id)) return { error: 'Pick a message.' };
  if (reply.length < 2) return { error: 'Write your reply first.' };
  if (reply.length > 4000) return { error: 'Keep the reply under 4,000 characters.' };
  const user = await adminUser();
  if (!user) return { error: 'Your session has ended. Sign in again.' };
  try {
    const msg = await asUser(user, async (c) => {
      const m = await helpMessageFor(c, id);
      if (!m) throw new ApiError('invalid-argument', 'That message no longer exists.');
      if (!m.email) throw new ApiError('invalid-argument', 'This member has no email address.');
      await setHelpStatus(c, id, 'answered');
      return m;
    });
    await transaction((c) =>
      queueMail(c, {
        to: msg.email!,
        subject: '',
        template: 'helpReply',
        props: {
          firstName: firstName(msg.name),
          topicLabel: HELP_TOPIC_LABELS[msg.topic] ?? 'help',
          question: msg.message,
          reply,
        },
        replyTo: env.founderInbox(),
      }),
    );
    after(() => deliverPendingMail().catch((e) => console.error('mail delivery', loggable(e))));
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message };
    console.error('help reply', loggable(e));
    return { error: 'Could not send. Try again in a minute.' };
  }
  revalidatePath('/admin/moderation');
  return { done: 'Reply sent and marked answered.' };
}

/** Mark a help message open, answered or closed. */
export async function helpStatusAction(_prev: ModState, form: FormData): Promise<ModState> {
  const id = String(form.get('id') ?? '');
  const status = String(form.get('status') ?? '');
  if (!UUID.test(id)) return { error: 'Pick a message.' };
  if (!(HELP_STATUSES as readonly string[]).includes(status)) return { error: 'Pick a status.' };
  return run('help status', (c) => setHelpStatus(c, id, status as HelpStatus), `Marked ${status}.`);
}
