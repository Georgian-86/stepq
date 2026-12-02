import { Text } from '@react-email/components';
import { CheckRow, Heading, Layout, layoutStyles as s, Muted, P, Strong } from './Layout';

/*
 * Emails to people who wrote to StepQ from the website or the app, and to applicants when an
 * admin decides on their application. All of them are replies about the person's own request,
 * so they are transactional: no unsubscribe link, and the founder's inbox is the reply-to.
 */

const SignOff = () => (
  <>
    <Muted>Chalo, chalte hain.</Muted>
    <Muted>Bhakti, StepQ</Muted>
  </>
);

/** The person's own words, quoted back so they know which request this is about. */
function Quote(p: { children: string }) {
  return (
    <Text
      style={{
        ...s.p,
        borderLeft: '3px solid #CFE8D8',
        paddingLeft: '12px',
        color: '#4A5A52',
        whiteSpace: 'pre-wrap',
      }}
    >
      {p.children}
    </Text>
  );
}

const excerpt = (t: string, n = 600) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

// ------------------------------------------------------------------ application received

export type ApplicationReceivedProps =
  | { firstName: string; kind: 'team'; roleLabel: string }
  | { firstName: string; kind: 'ambassador'; city: string };

export const applicationReceivedSubject = (p: ApplicationReceivedProps) =>
  p.kind === 'team'
    ? `We got your application, ${p.firstName}`
    : `Thanks for applying to be a StepQ ambassador, ${p.firstName}`;

export function ApplicationReceived(p: ApplicationReceivedProps & { siteUrl: string }) {
  const team = p.kind === 'team';
  return (
    <Layout
      siteUrl={p.siteUrl}
      mood="happy"
      preview={
        team ? 'Your application reached the StepQ team.' : 'Your ambassador application is in.'
      }
    >
      <Heading>{`Thank you, ${p.firstName}!`}</Heading>
      <P>
        {team
          ? `Your application for ${p.roleLabel} reached us, résumé and all. We read every application ourselves.`
          : `Your application to be a StepQ ambassador in ${p.city} reached us. We read every application ourselves.`}
      </P>
      <Strong>What happens next</Strong>
      <CheckRow>We review applications within 7 working days.</CheckRow>
      <CheckRow>
        {team
          ? 'If your profile fits, we email you to set up a call.'
          : 'If it is a fit, we email you with your ambassador kit.'}
      </CheckRow>
      <CheckRow>Either way, we will let you know.</CheckRow>
      <P>Want to add something? Just reply to this email.</P>
      <SignOff />
    </Layout>
  );
}

// ------------------------------------------------------------------ message received

export type MessageReceivedProps = { firstName: string; topicLabel: string; message: string };

export const messageReceivedSubject = (p: MessageReceivedProps) =>
  `We got your message, ${p.firstName}`;

export function MessageReceived(p: MessageReceivedProps & { siteUrl: string }) {
  return (
    <Layout siteUrl={p.siteUrl} mood="happy" preview="Your message reached the StepQ founder.">
      <Heading>{`Thanks for writing, ${p.firstName}`}</Heading>
      <P>{`Your message about ${p.topicLabel.toLowerCase()} reached me. I read every one myself and usually reply within 2 working days.`}</P>
      <Strong>You wrote</Strong>
      <Quote>{excerpt(p.message)}</Quote>
      <P>To add anything, just reply to this email.</P>
      <SignOff />
    </Layout>
  );
}

// ------------------------------------------------------------------ job application decided

export type TeamUpdateProps = {
  firstName: string;
  roleLabel: string;
  outcome: 'offer' | 'accepted' | 'rejected';
};

export const teamUpdateSubject = (p: TeamUpdateProps) =>
  ({
    offer: `An offer from StepQ: ${p.roleLabel}`,
    accepted: `Welcome to the StepQ team, ${p.firstName}!`,
    rejected: `Your StepQ application for ${p.roleLabel}`,
  })[p.outcome];

export function TeamUpdate(p: TeamUpdateProps & { siteUrl: string }) {
  if (p.outcome === 'offer') {
    return (
      <Layout
        siteUrl={p.siteUrl}
        mood="cheer"
        preview={`We would love you to join StepQ as ${p.roleLabel}.`}
      >
        <Heading>{`Good news, ${p.firstName}!`}</Heading>
        <P>{`We loved talking to you, and we would like to offer you the role of ${p.roleLabel} at StepQ.`}</P>
        <Strong>What happens next</Strong>
        <CheckRow>Reply to this email to accept, or with any questions.</CheckRow>
        <CheckRow>We will send the written offer with the details we discussed.</CheckRow>
        <CheckRow>Then we agree your start date together.</CheckRow>
        <P>We are excited to build StepQ with you.</P>
        <SignOff />
      </Layout>
    );
  }
  if (p.outcome === 'accepted') {
    return (
      <Layout siteUrl={p.siteUrl} mood="cheer" preview="You are now part of the StepQ team.">
        <Heading>{`Welcome aboard, ${p.firstName}!`}</Heading>
        <P>{`It is official: you are joining StepQ as ${p.roleLabel}. We are so glad to have you.`}</P>
        <Strong>Before your first day</Strong>
        <CheckRow>We will add you to the team chat and tools.</CheckRow>
        <CheckRow>You will get a short welcome plan for your first week.</CheckRow>
        <CheckRow>Install StepQ and start walking with us.</CheckRow>
        <P>Questions in the meantime? Just reply.</P>
        <SignOff />
      </Layout>
    );
  }
  return (
    <Layout siteUrl={p.siteUrl} preview="An update on your StepQ application.">
      <Heading>{`Thank you, ${p.firstName}`}</Heading>
      <P>{`Thank you for applying for ${p.roleLabel} and for the time you gave us. We have decided not to go ahead with your application this time.`}</P>
      <P>
        This was a hard call, and it is not a judgement on your talent. We are a small team and can
        only take on a few people right now. We will keep your details, and if a role comes up that
        fits you, we would love to hear from you again.
      </P>
      <P>We wish you the very best, and hope to see you walking with StepQ.</P>
      <SignOff />
    </Layout>
  );
}

// ------------------------------------------------------------------ ambassador not selected

export type AmbassadorNotSelectedProps = { firstName: string; city: string };

export const ambassadorNotSelectedSubject = (p: AmbassadorNotSelectedProps) =>
  `Your StepQ ambassador application, ${p.firstName}`;

export function AmbassadorNotSelected(p: AmbassadorNotSelectedProps & { siteUrl: string }) {
  return (
    <Layout siteUrl={p.siteUrl} preview="An update on your ambassador application.">
      <Heading>{`Thank you, ${p.firstName}`}</Heading>
      <P>{`Thank you for wanting to get ${p.city} walking with StepQ. We can only take a few ambassadors in each city right now, and we are not able to take you on this time.`}</P>
      <P>
        You can still be part of it: walk with your friends on StepQ, join a QRun near you, and
        apply again when we open more places. We would love to hear from you.
      </P>
      <SignOff />
    </Layout>
  );
}

// ------------------------------------------------------------------ help reply

export type HelpReplyProps = {
  firstName: string;
  topicLabel: string;
  question: string;
  reply: string;
};

export const helpReplySubject = (p: HelpReplyProps) =>
  `Re: your StepQ ${p.topicLabel.toLowerCase()} message`;

export function HelpReply(p: HelpReplyProps & { siteUrl: string }) {
  return (
    <Layout siteUrl={p.siteUrl} mood="happy" preview={excerpt(p.reply, 90)}>
      <Heading>{`Hi ${p.firstName},`}</Heading>
      <Text style={{ ...s.p, whiteSpace: 'pre-wrap' }}>{p.reply}</Text>
      <Strong>You wrote</Strong>
      <Quote>{excerpt(p.question)}</Quote>
      <P>Anything else? Reply to this email, or write to us from Profile, then Help in the app.</P>
      <SignOff />
    </Layout>
  );
}
