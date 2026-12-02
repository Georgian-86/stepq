import { describe, expect, it } from 'vitest';
import { render } from './index';

const opts = { siteUrl: 'https://stepq.in' };

describe('reply emails', () => {
  it('applicationReceived for a job and for an ambassador', async () => {
    const team = await render(
      'applicationReceived',
      { firstName: 'Riya', kind: 'team', roleLabel: 'Social Media & Content Creator Intern' },
      opts,
    );
    expect(team.subject).toBe('We got your application, Riya');
    expect(team.html).toContain('Social Media &amp; Content Creator Intern');
    expect(team.html).toContain('within 7 working days');
    const amb = await render(
      'applicationReceived',
      { firstName: 'Riya', kind: 'ambassador', city: 'Pune' },
      opts,
    );
    expect(amb.subject).toBe('Thanks for applying to be a StepQ ambassador, Riya');
    expect(amb.html).toContain('ambassador in Pune');
  });

  it('messageReceived quotes the message back, escaped and trimmed', async () => {
    const r = await render(
      'messageReceived',
      { firstName: 'Riya', topicLabel: 'Partnership', message: `<b>hi</b> ${'x'.repeat(700)}` },
      opts,
    );
    expect(r.subject).toBe('We got your message, Riya');
    expect(r.html).toContain('about partnership');
    expect(r.html).toContain('&lt;b&gt;hi&lt;/b&gt;');
    expect(r.html).toContain('…');
  });

  it('teamUpdate has a different email for each outcome', async () => {
    const base = { firstName: 'Riya', roleLabel: 'Design Intern' };
    const offer = await render('teamUpdate', { ...base, outcome: 'offer' }, opts);
    expect(offer.subject).toBe('An offer from StepQ: Design Intern');
    expect(offer.html).toContain('Reply to this email to accept');
    const yes = await render('teamUpdate', { ...base, outcome: 'accepted' }, opts);
    expect(yes.subject).toBe('Welcome to the StepQ team, Riya!');
    const no = await render('teamUpdate', { ...base, outcome: 'rejected' }, opts);
    expect(no.subject).toBe('Your StepQ application for Design Intern');
    expect(no.html).toContain('not to go ahead');
  });

  it('ambassadorNotSelected and helpReply', async () => {
    const no = await render('ambassadorNotSelected', { firstName: 'Riya', city: 'Pune' }, opts);
    expect(no.subject).toBe('Your StepQ ambassador application, Riya');
    const reply = await render(
      'helpReply',
      {
        firstName: 'Riya',
        topicLabel: 'Bug',
        question: 'Steps not syncing',
        reply: 'Try this:\n1. Open Health Connect',
      },
      opts,
    );
    expect(reply.subject).toBe('Re: your StepQ bug message');
    expect(reply.html).toContain('Steps not syncing');
    expect(reply.text).toContain('Open Health Connect');
  });
});
