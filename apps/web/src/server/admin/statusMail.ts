import { firstName } from '@stepq/core';
import { ROLE_LABELS } from '@stepq/schemas';
import type { Client } from '../db';
import { env } from '../env';
import { queueMail, type MailInput } from '../mail';

/**
 * The email an applicant gets when an admin sets their application to a deciding status on the
 * dashboard. Each (application, outcome) is emailed once: setting the same status again, or
 * going back and forth, never sends a second copy.
 *
 * | Table                   | Status               | Email                              |
 * | ----------------------- | -------------------- | ---------------------------------- |
 * | team_applications       | waiting_confirmation | teamUpdate (offer)                 |
 * | team_applications       | accepted             | teamUpdate (welcome to the team)   |
 * | team_applications       | rejected             | teamUpdate (not this time)         |
 * | ambassador_applications | approved             | ambassadorApproved (first time)    |
 * | ambassador_applications | rejected             | ambassadorNotSelected              |
 */
const TEAM_OUTCOME = {
  waiting_confirmation: 'offer',
  accepted: 'accepted',
  rejected: 'rejected',
} as const;

/** Builds the email for this change, or null when the status sends none. Reads with `c`. */
export async function statusMail(
  c: Client,
  table: string,
  id: string,
  value: string,
): Promise<MailInput | null> {
  const ref = `${table}:${id}:${value}`;
  if (table === 'team_applications' && value in TEAM_OUTCOME) {
    const { rows } = await c.query<{ name: string; email: string; role: string }>(
      'select name, email, role from stepq.team_applications where id::text = $1',
      [id],
    );
    const a = rows[0];
    if (!a) return null;
    return {
      to: a.email,
      subject: '',
      template: 'teamUpdate',
      props: {
        ref,
        firstName: firstName(a.name),
        roleLabel: ROLE_LABELS[a.role as keyof typeof ROLE_LABELS] ?? a.role,
        outcome: TEAM_OUTCOME[value as keyof typeof TEAM_OUTCOME],
      },
      replyTo: env.founderInbox(),
    };
  }
  if (table === 'ambassador_applications' && (value === 'approved' || value === 'rejected')) {
    const { rows } = await c.query<{ name: string; email: string; city: string }>(
      'select name, email, city from stepq.ambassador_applications where id::text = $1',
      [id],
    );
    const a = rows[0];
    if (!a) return null;
    if (value === 'rejected') {
      return {
        to: a.email,
        subject: '',
        template: 'ambassadorNotSelected',
        props: { ref, firstName: firstName(a.name), city: a.city },
        replyTo: env.founderInbox(),
      };
    }
    const kitUrl = env.ambassadorKitUrl();
    return {
      to: a.email,
      subject: '',
      template: 'ambassadorApproved',
      props: { ref, firstName: firstName(a.name), city: a.city, ...(kitUrl ? { kitUrl } : {}) },
      replyTo: env.founderInbox(),
    };
  }
  return null;
}

/**
 * Queues `mail` unless this outcome was already emailed. The approve link in the founder's
 * alert email sends the ambassador welcome too, so that template also counts earlier sends
 * to the same address.
 */
export async function queueStatusMail(c: Client, mail: MailInput): Promise<boolean> {
  const ref = (mail.props as { ref: string }).ref;
  const { rows } = await c.query(
    `select 1 from stepq.mail
      where template = $1 and status <> 'cancelled'
        and (props->>'ref' = $2 or ($1 = 'ambassadorApproved' and to_addr = $3))
      limit 1`,
    [mail.template, ref, mail.to],
  );
  if (rows.length > 0) return false;
  await queueMail(c, mail);
  return true;
}
