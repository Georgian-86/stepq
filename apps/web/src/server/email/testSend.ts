import { catalog, render, type TemplateName } from '@stepq/emails';
import { transaction } from '../db';
import { env } from '../env';
import { ApiError } from '../errors';
import { queueMail } from '../mail';

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i;
export const MAX_TEST_RECIPIENTS = 5;

/** Comma-separated addresses → a checked list (at most MAX_TEST_RECIPIENTS). */
export function parseTestRecipients(raw: string): string[] {
  const list = [
    ...new Set(
      raw
        .split(/[\s,;]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  if (!list.length || list.length > MAX_TEST_RECIPIENTS || !list.every((a) => EMAIL.test(a))) {
    throw new ApiError('invalid-argument', `Give 1 to ${MAX_TEST_RECIPIENTS} email addresses.`);
  }
  return list;
}

/** Sample props for templates whose catalog sample is Supabase's own variables. */
const OVERRIDES: Partial<Record<TemplateName, object>> = {
  passwordChanged: {
    firstName: 'Riya',
    changedAtIst: '28 Nov 2026, 9:41 pm IST',
    resetUrl: 'https://stepq.in',
  },
};

/**
 * Queues one copy of every member email, with its sample data and "[Test]" in the subject, to
 * each address. For checking how they look in real inboxes; touches no member's data.
 */
export async function queueTestEmails(to: string[]): Promise<number> {
  let n = 0;
  await transaction(async (c) => {
    for (const e of catalog) {
      const props = OVERRIDES[e.name] ?? e.sample;
      const { subject } = await render(e.name as TemplateName, props as never, {
        siteUrl: env.siteUrl(),
      });
      for (const addr of to) {
        await queueMail(c, {
          to: addr,
          subject: `[Test] ${subject}`,
          template: e.name,
          props,
        });
        n++;
      }
    }
  });
  return n;
}
