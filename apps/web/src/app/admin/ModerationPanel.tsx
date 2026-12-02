'use client';

import { useActionState } from 'react';
import { HELP_TOPIC_LABELS } from '@/lib/helpTopics';
import type { HelpMessage, ReportedPost } from '@/server/admin/moderation';
import {
  helpReplyAction,
  helpStatusAction,
  moderatePostAction,
  type ModState,
} from './moderationActions';

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

const TOPICS = HELP_TOPIC_LABELS;

function Result({ state }: { state: ModState }) {
  if (state.error)
    return (
      <p role="alert" className="type-web-small text-tomato-text">
        {state.error}
      </p>
    );
  if (state.done)
    return (
      <p role="status" className="type-web-small text-deep">
        {state.done}
      </p>
    );
  return null;
}

const pill = 'type-web-small rounded-pill px-4 py-2 font-bold disabled:opacity-50';

/** Reported Community posts with open reports: remove for good, or keep and clear the reports. */
export function ReportQueue({ posts }: { posts: ReportedPost[] }) {
  const [state, action, pending] = useActionState<ModState, FormData>(moderatePostAction, {});
  return (
    <section className="rounded-card bg-white p-5 shadow-card">
      <h2 className="type-app-subheading mb-1">
        Reported posts{posts.length > 0 ? ` (${posts.length})` : ''}
      </h2>
      <p className="type-web-small mb-2 text-muted">
        Three open reports hide a post from everyone but its author. Act within 24 hours (IT Rules
        and the App Store and Play policies). Remove takes it down for good; Keep sets these reports
        aside and shows it again.
      </p>
      <Result state={state} />
      <ul>
        {posts.map((p) => (
          <li key={p.id} className="flex flex-wrap items-start gap-3 py-3 edge-b">
            <div className="min-w-[220px] flex-1">
              <div className="type-web-body-strong">
                {p.authorName}{' '}
                <span className="type-web-small font-normal text-muted">
                  @{p.author} · posted {when(p.createdAt)}
                </span>
              </div>
              <div
                className={`type-web-small mt-1 ${p.openReports >= 3 ? 'text-tomato-text' : 'text-deep'}`}
              >
                {p.openReports} open report{p.openReports === 1 ? '' : 's'}
                {p.openReports >= 3 ? ' · hidden' : ''}
                {p.reasons ? ` · ${p.reasons}` : ''} · last {when(p.lastReportAt)}
              </div>
              {p.body && (
                <p className="type-web-body mt-1 whitespace-pre-wrap break-words">{p.body}</p>
              )}
            </div>
            <div className="flex gap-2">
              <form action={action}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="decision" value="remove" />
                <button type="submit" disabled={pending} className={`${pill} bg-tomato text-white`}>
                  Remove
                </button>
              </form>
              <form action={action}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="decision" value="keep" />
                <button type="submit" disabled={pending} className={`${pill} bg-page text-ink`}>
                  Keep
                </button>
              </form>
            </div>
          </li>
        ))}
        {posts.length === 0 && (
          <li className="type-web-small py-4 text-muted">No open reports. All caught up.</li>
        )}
      </ul>
    </section>
  );
}

/** Help messages from the app. Reply by email, then mark them answered or closed. */
export function HelpInbox({
  messages,
  open,
  showAll,
}: {
  messages: HelpMessage[];
  open: number;
  showAll: boolean;
}) {
  const [state, action, pending] = useActionState<ModState, FormData>(helpStatusAction, {});
  return (
    <section className="rounded-card bg-white p-5 shadow-card">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="type-app-subheading">Help messages{open > 0 ? ` (${open} open)` : ''}</h2>
        <a
          href={showAll ? '/admin/moderation' : '/admin/moderation?help=all'}
          className="type-web-small font-bold text-deep underline"
        >
          {showAll ? 'Show open only' : 'Show all'}
        </a>
      </div>
      <p className="type-web-small mb-2 text-muted">
        Sent from the app (Profile → Help). Reply here and StepQ emails the member; their answer
        comes back to connect@stepq.in. Grievances: acknowledge within 24 hours and resolve within
        15 days.
      </p>
      <Result state={state} />
      <ul>
        {messages.map((m) => (
          <li key={m.id} className="flex flex-wrap items-start gap-3 py-3 edge-b">
            <div className="min-w-[220px] flex-1">
              <div className="type-web-body-strong flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-[12px] ${
                    m.topic === 'grievance'
                      ? 'bg-tomato-soft text-tomato-text'
                      : 'bg-mint text-deep'
                  }`}
                >
                  {TOPICS[m.topic] ?? m.topic}
                </span>
                {m.name}
                <span className="type-web-small font-normal text-muted">
                  @{m.username} · {when(m.createdAt)} · {m.platform ?? '?'} {m.appVersion ?? ''}
                </span>
              </div>
              {m.email && (
                <a
                  className="type-web-small text-deep underline"
                  href={`mailto:${m.email}?subject=${encodeURIComponent('Re: your message to StepQ')}`}
                >
                  {m.email}
                </a>
              )}
              <p className="type-web-body mt-1 whitespace-pre-wrap break-words">{m.message}</p>
              {m.email && <ReplyForm id={m.id} />}
            </div>
            <form action={action} className="flex items-center gap-2">
              <input type="hidden" name="id" value={m.id} />
              <span className="type-web-small text-muted">{m.status}</span>
              {m.status !== 'answered' && (
                <button
                  type="submit"
                  name="status"
                  value="answered"
                  disabled={pending}
                  className={`${pill} bg-deep text-white`}
                >
                  Answered
                </button>
              )}
              {m.status !== 'closed' && (
                <button
                  type="submit"
                  name="status"
                  value="closed"
                  disabled={pending}
                  className={`${pill} bg-page text-ink`}
                >
                  Close
                </button>
              )}
              {m.status !== 'open' && (
                <button
                  type="submit"
                  name="status"
                  value="open"
                  disabled={pending}
                  className={`${pill} bg-page text-ink`}
                >
                  Reopen
                </button>
              )}
            </form>
          </li>
        ))}
        {messages.length === 0 && (
          <li className="type-web-small py-4 text-muted">No {showAll ? '' : 'open '}messages.</li>
        )}
      </ul>
    </section>
  );
}

/** "Reply by email": sends the member a StepQ email with this text and marks it answered. */
function ReplyForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<ModState, FormData>(helpReplyAction, {});
  return (
    <details className="mt-2">
      <summary className="type-web-small cursor-pointer font-bold text-deep">
        Reply by email
      </summary>
      <form action={action} className="mt-2 flex flex-col gap-2">
        <input type="hidden" name="id" value={id} />
        <textarea
          name="reply"
          required
          minLength={2}
          maxLength={4000}
          rows={5}
          placeholder="Your reply. The email already starts with “Hi {name},” and ends with the StepQ sign-off."
          className="type-web-body rounded-[12px] border-[1.5px] border-line bg-white p-3 focus:border-deep focus:outline-none"
        />
        <Result state={state} />
        <button
          type="submit"
          disabled={pending || Boolean(state.done)}
          className={`${pill} self-start bg-deep text-white`}
        >
          {pending ? 'Sending…' : state.done ? 'Sent' : 'Send reply'}
        </button>
      </form>
    </details>
  );
}
