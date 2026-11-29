import { render, type Rendered, type TemplateName } from '@stepq/emails';
import { query, type Client } from './db';
import { env } from './env';
import { loggable } from './errors';

export type MailInput = {
  to: string;
  subject: string;
  template: TemplateName;
  props: object;
  replyTo?: string;
  /** Extra headers, e.g. List-Unsubscribe on lifecycle mail. */
  headers?: Record<string, string>;
};
export type OutgoingMail = Rendered & {
  to: string;
  /** Template name, sent to Resend as a tag for per-email stats. */
  template?: string;
  replyTo?: string;
  headers?: Record<string, string>;
};
export type MailTransport = (mail: OutgoingMail) => Promise<void>;

export const MAX_ATTEMPTS = 6;
const MAX_AGE = '24 hours';
/** A failed send waits 5, 15, 45, 135, 405 minutes before the next try (about 10 h in all). */
const RETRY_BASE_MIN = 5;
/** A send that has not finished in this long is assumed lost and tried again. */
const STALE_SENDING = '5 minutes';

/** Queues a mail in the caller's transaction, so it exists only if the request's writes commit. */
export async function queueMail(c: Client, mail: MailInput): Promise<string> {
  const { rows } = await c.query<{ id: string }>(
    `insert into stepq.mail (to_addr, subject, template, props, reply_to, headers)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [
      mail.to,
      mail.subject,
      mail.template,
      JSON.stringify(mail.props),
      mail.replyTo ?? null,
      mail.headers ? JSON.stringify(mail.headers) : null,
    ],
  );
  return rows[0]!.id;
}

let override: MailTransport | null | undefined;
/** Tests only. */
export function setMailTransport(t: MailTransport | null | undefined): void {
  override = t;
}

/** Resend if RESEND_API_KEY is set, else SMTP if SMTP_HOST is set; null = keep mail queued. */
export function getMailTransport(): MailTransport | null {
  if (override !== undefined) return override;
  if (env.mailTransport() === 'outbox') return null;
  // e2e: render and mark sent, without sending anything.
  if (env.mailTransport() === 'log') return async () => {};
  const from = env.mailFrom();
  const key = env.resendApiKey();
  if (key) {
    return async (mail) => {
      // Resend allows a few requests a second; on 429, wait a moment and try once more.
      const post = () =>
        fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from,
            to: mail.to,
            subject: mail.subject,
            html: mail.html,
            text: mail.text,
            ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
            ...(mail.headers ? { headers: mail.headers } : {}),
            ...(mail.template ? { tags: [{ name: 'template', value: mail.template }] } : {}),
          }),
        });
      let res = await post();
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 1100));
        res = await post();
      }
      if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
    };
  }
  const smtp = env.smtp();
  if (smtp.host) {
    return async (mail) => {
      const { createTransport } = await import('nodemailer');
      await createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.port === 465,
        auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
      }).sendMail({
        from,
        to: mail.to,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        ...(mail.replyTo ? { replyTo: mail.replyTo } : {}),
        ...(mail.headers ? { headers: mail.headers } : {}),
      });
    };
  }
  return null;
}

type MailRow = {
  id: string;
  to_addr: string;
  subject: string;
  template: TemplateName;
  props: object;
  reply_to: string | null;
  headers: Record<string, string> | null;
  attempts: number;
};

/**
 * Sends queued mail, one row at a time (claimed with SKIP LOCKED so concurrent runs never send
 * twice). Runs after each request's response, so a failed send is retried by a later request,
 * with growing gaps, up to MAX_ATTEMPTS within 24 h, then marked failed. With no transport configured, mail stays
 * queued and goes out once one is.
 */
export async function deliverPendingMail(limit = 10): Promise<number> {
  const transport = getMailTransport();
  if (!transport) return 0;
  let sent = 0;
  for (let i = 0; i < limit; i++) {
    const { rows } = await query<MailRow>(
      `update stepq.mail set status = 'sending', attempts = attempts + 1, updated_at = now()
       where id = (
         select id from stepq.mail
         where ((status = 'queued' and (attempts = 0
                 or updated_at < now() - make_interval(mins => ${RETRY_BASE_MIN} * power(3, attempts - 1)::int)))
             or (status = 'sending' and updated_at < now() - interval '${STALE_SENDING}'))
           and created_at > now() - interval '${MAX_AGE}'
         order by id limit 1 for update skip locked)
       returning id, to_addr, subject, template, props, reply_to, headers, attempts`,
    );
    const mail = rows[0];
    if (!mail) break;
    try {
      const rendered = await render(mail.template, mail.props as never, { siteUrl: env.siteUrl() });
      await transport({
        ...rendered,
        subject: mail.subject || rendered.subject,
        to: mail.to_addr,
        template: mail.template,
        ...(mail.reply_to ? { replyTo: mail.reply_to } : {}),
        ...(mail.headers ? { headers: mail.headers } : {}),
      });
      await query(
        `update stepq.mail set status = 'sent', sent_at = now(), updated_at = now() where id = $1`,
        [mail.id],
      );
      sent++;
    } catch (err) {
      const lastError = loggable(err).message;
      const status = mail.attempts >= MAX_ATTEMPTS ? 'failed' : 'queued';
      console.error('mail delivery failed', {
        mailId: mail.id,
        attempts: mail.attempts,
        lastError,
      });
      await query(
        `update stepq.mail set status = $2, last_error = $3, updated_at = now() where id = $1`,
        [mail.id, status, lastError],
      );
    }
  }
  return sent;
}
