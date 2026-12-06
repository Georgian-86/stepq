/**
 * How the admin dashboard shows each table: names, the columns shown by default (and in what
 * order), which columns get a filter, and the statuses an admin can set. Plain data, shared by
 * the server (queries, `stepq.set_status` checks) and the dashboard's client components. Tables
 * not listed here still show, with every column, under their own name.
 */

export type Tone = 'neutral' | 'info' | 'warn' | 'good' | 'bad';
export type StatusOption = { value: string; label: string; tone: Tone };
export type StatusDef = {
  column: string;
  /** Heading for the column and its controls. */
  label: string;
  options: StatusOption[];
  /** The status can be cleared (shown as "Not set"). */
  clearable?: boolean;
  /** Values with an effect outside the dashboard (an email), each confirmed first. */
  confirm?: Record<string, string>;
};
export type TableDef = {
  label: string;
  /** One line under the title. */
  blurb?: string;
  internal?: boolean;
  /** Columns shown by default, in this order. Every other column can be turned on. */
  columns?: string[];
  /** Columns with a filter menu (their distinct values). */
  filters?: string[];
  status?: StatusDef;
};

export const TABLES: Record<string, TableDef> = {
  waitlist: {
    label: 'Waitlist',
    blurb: 'People who joined the waitlist on the site.',
    columns: [
      'position',
      'name',
      'email',
      'username',
      'gender',
      'age_group',
      'country',
      'source',
      'created_at',
    ],
    filters: ['gender', 'age_group', 'country', 'source'],
  },
  founder_messages: {
    label: 'Colab reqs',
    blurb: 'Collaboration requests from "Collaborate with us".',
    columns: ['name', 'topic', 'email', 'phone', 'message', 'created_at'],
    filters: ['topic'],
  },
  team_applications: {
    label: 'Job applications',
    blurb: 'Applications from "Join the team", with résumés.',
    columns: ['name', 'status', 'role', 'email', 'phone', 'link', 'resume', 'why', 'created_at'],
    filters: ['role'],
    status: {
      column: 'status',
      label: 'Status',
      options: [
        { value: 'pending_review', label: 'Pending for review', tone: 'neutral' },
        { value: 'contacted', label: 'Contacted', tone: 'info' },
        { value: 'considered', label: 'Considered', tone: 'info' },
        { value: 'waiting_confirmation', label: 'Waiting confirmation', tone: 'warn' },
        { value: 'accepted', label: 'Accepted', tone: 'good' },
        { value: 'rejected', label: 'Rejected', tone: 'bad' },
      ],
      confirm: {
        waiting_confirmation:
          'This emails them an offer for the role and asks them to reply to accept (once per application). Continue?',
        accepted: 'This emails them a welcome to the StepQ team (once per application). Continue?',
        rejected: 'This emails them a kind "not this time" note (once per application). Continue?',
      },
    },
  },
  ambassador_applications: {
    label: 'Brand ambassadors',
    blurb: 'Brand ambassador applications.',
    columns: [
      'name',
      'status',
      'instagram',
      'followers',
      'city',
      'college_or_company',
      'email',
      'phone',
      'plan',
      'created_at',
    ],
    filters: ['city', 'followers'],
    status: {
      column: 'status',
      label: 'Status',
      options: [
        { value: 'pending', label: 'Pending', tone: 'neutral' },
        { value: 'contacted', label: 'Contacted', tone: 'info' },
        { value: 'approved', label: 'Approved', tone: 'good' },
        { value: 'rejected', label: 'Rejected', tone: 'bad' },
      ],
      confirm: {
        approved:
          'Approving emails them the ambassador welcome (the first time only). Approve this ambassador?',
        rejected: 'This emails them a kind "not this time" note (once per application). Continue?',
      },
    },
  },
  backings: {
    label: 'Backings',
    blurb:
      'Fund StepQ backings, paid through Razorpay (older ones over UPI). A paid backing is verified on its own; verified backers who opted in appear on the backers wall.',
    columns: [
      'name',
      'status',
      'amount',
      'reference',
      'razorpay_payment_id',
      'phone',
      'show_on_wall',
      'created_at',
    ],
    filters: ['show_on_wall'],
    status: {
      column: 'status',
      label: 'Status',
      options: [
        { value: 'pending', label: 'Pending', tone: 'warn' },
        { value: 'verified', label: 'Verified', tone: 'good' },
        { value: 'rejected', label: 'Rejected', tone: 'bad' },
      ],
      confirm: {
        verified: 'Verifying adds this backer to the public backers wall if they opted in. Verify?',
      },
    },
  },
  mail: {
    label: 'Mail',
    blurb: 'Every email the site sent or queued, and whether it needs a reply.',
    columns: ['to_addr', 'template', 'reply_status', 'status', 'attempts', 'created_at'],
    filters: ['template', 'status'],
    status: {
      column: 'reply_status',
      label: 'Reply',
      clearable: true,
      options: [
        { value: 'revert_pending', label: 'Revert pending', tone: 'warn' },
        { value: 'reverted', label: 'Reverted', tone: 'good' },
      ],
    },
  },
  parental_consents: {
    label: 'Parental consent',
    blurb:
      "Parents' answers for app users aged 13 to 17 (DPDP Act s.9). Read-only; the one-time link is never shown.",
    columns: [
      'status',
      'parent_name',
      'parent_email',
      'relationship',
      'responder_name',
      'responder_birth_year',
      'request_count',
      'created_at',
      'responded_at',
    ],
    filters: ['status', 'relationship'],
  },
  store_subscriptions: {
    label: 'App Store subscriptions',
    blurb:
      'StepQ Pro bought in the iOS app, as confirmed by Apple. Read-only; Apple sends renewals, refunds and expiries.',
    columns: [
      'user_id',
      'product_id',
      'environment',
      'expires_at',
      'revoked_at',
      'auto_renew',
      'updated_at',
      'created_at',
    ],
    filters: ['product_id', 'environment', 'auto_renew'],
  },
  payments: {
    label: 'Payments',
    blurb:
      'Razorpay payments from the Android app: Pro, extra QRun hostings (₹99) and streak restores (₹10). Read-only; only payments Razorpay confirmed are marked paid. Test-mode payments have live off.',
    columns: [
      'status',
      'product',
      'amount_inr',
      'name',
      'username',
      'email',
      'live',
      'razorpay_payment_id',
      'created_at',
      'paid_at',
    ],
    filters: ['status', 'product', 'live'],
  },
  razorpay_subscriptions: {
    label: 'Pro subscriptions (Razorpay)',
    blurb:
      'StepQ Pro bought on Android, ₹99 a month or ₹899 a year. Pro lasts until current_end while the subscription is paid up. Read-only; Razorpay sends renewals and cancellations.',
    columns: [
      'status',
      'product',
      'current_end',
      'cancel_at_period_end',
      'name',
      'username',
      'email',
      'live',
      'created_at',
    ],
    filters: ['status', 'product', 'cancel_at_period_end', 'live'],
  },
  payment_credits: {
    label: 'Unused paid credits',
    blurb: 'QRun hostings and streak restores members paid for and have not used yet.',
    columns: ['username', 'kind', 'balance', 'updated_at'],
    filters: ['kind'],
  },
  price_list: {
    label: 'Prices',
    blurb: 'What the app charges. Pro prices come from the Razorpay plans.',
    columns: ['product', 'label', 'price_inr', 'was_inr', 'kind', 'period_months', 'updated_at'],
  },
  blocked_terms: {
    label: 'Blocked words',
    blurb:
      "Words the Community refuses in posts and replies (whole words, any case). Read-only here; add or remove them in Supabase's SQL editor.",
    columns: ['term', 'created_at'],
  },
  support_requests: {
    label: 'Help messages',
    blurb:
      'Messages members sent from the app (Profile → Help). Reply by email, then mark them on the Moderation page.',
    columns: ['status', 'topic', 'message', 'name', 'username', 'email', 'platform', 'created_at'],
    filters: ['status', 'topic', 'platform'],
  },
  reported_posts: {
    label: 'Reported posts',
    blurb:
      'Community posts members reported. Three open reports hide a post; remove or keep it on the Moderation page.',
    columns: ['status', 'body', 'author', 'open_reports', 'reports', 'reasons', 'last_report_at'],
    filters: ['status'],
  },
  admins: { label: 'Admins', columns: ['name', 'email', 'added_by', 'created_at'] },
  push_campaigns: {
    label: 'Push notifications',
    blurb: 'Notifications sent to the StepQ app. Write a new one above the list.',
    columns: [
      'title',
      'body',
      'audience',
      'status',
      'send_at',
      'recipients',
      'delivered',
      'failed',
      'error',
      'created_by',
    ],
    filters: ['audience', 'status'],
  },
  email_sends: {
    label: 'Member email log',
    internal: true,
    blurb: 'Automatic member emails, one row per person, email and key (e.g. the week).',
    columns: ['kind', 'key', 'lifecycle', 'user_id', 'mail_id', 'created_at'],
    filters: ['kind', 'lifecycle'],
  },
  email_prefs: {
    label: 'Email preferences',
    blurb: 'What members chose from the link in their emails. No row means everything is on.',
    columns: [
      'user_id',
      'tips',
      'weekly',
      'milestones',
      'social',
      'challenges',
      'unsubscribed_all_at',
      'updated_at',
    ],
  },
  email_state: { label: 'Email plan state', internal: true },
  email_meta: { label: 'Email job', internal: true },
  push_sends: {
    label: 'Push nudge log',
    internal: true,
    columns: ['kind', 'day', 'user_id', 'created_at'],
    filters: ['kind', 'day'],
  },
  cookie_consents: {
    label: 'Cookie consents',
    blurb:
      'Every choice made in the cookie banner or on /cookies. One consent ID per browser, so a change of mind shows as a new row with the same ID.',
    columns: ['choice', 'source', 'consent_id', 'policy_version', 'path', 'created_at'],
    filters: ['choice', 'source', 'policy_version'],
  },
  site_events: {
    label: 'Website clicks',
    internal: true,
    columns: ['kind', 'path', 'label', 'referrer', 'created_at'],
    filters: ['kind', 'path'],
  },
  stats: { label: 'Live counter', internal: true },
  rate_limits: { label: 'Rate limits', internal: true },
  requests: { label: 'Requests', internal: true },
  chunks: { label: 'Upload chunks', internal: true },
};

const COLUMN_LABELS: Record<string, string> = {
  id: 'ID',
  created_at: 'Received',
  updated_at: 'Updated',
  sent_at: 'Sent',
  approved_at: 'Approved',
  verified_at: 'Verified',
  to_addr: 'To',
  parent_name: 'Parent (as asked)',
  parent_email: 'Parent email',
  responder_name: 'Signed by',
  responder_birth_year: 'Birth year (declared)',
  request_count: 'Requests sent',
  responded_at: 'Answered',
  notice_version: 'Notice version',
  consent_id: 'Consent ID',
  policy_version: 'Banner version',
  reply_status: 'Reply',
  status: 'Status',
  age_group: 'Age group',
  college_or_company: 'College / company',
  show_on_wall: 'On wall',
  wall_name: 'Wall name',
  resume: 'Résumé',
  resume_name: 'Résumé file',
  why: 'Why StepQ',
  user_id: 'User ID',
  added_by: 'Added by',
  last_error: 'Last error',
  reply_to: 'Reply to',
  amount: 'Amount (₹)',
  send_at: 'Sends at',
  image_url: 'Picture',
  created_by: 'By',
};

export function columnLabel(name: string): string {
  if (COLUMN_LABELS[name]) return COLUMN_LABELS[name];
  const s = name.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const tableLabel = (name: string) => TABLES[name]?.label ?? name;

export function statusOption(def: StatusDef, value: string | null): StatusOption | undefined {
  return def.options.find((o) => o.value === value);
}

/** Readable text for a stored enum value such as `25_34` or `pending_review`. */
export function prettyValue(value: string): string {
  if (/^\d+_\d+$/.test(value)) return value.replace('_', '–');
  if (/^\d+k_\d+k$/.test(value)) return value.replace('_', '–');
  const s = value.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Pill and dot colours per tone (status colours always come with their label). */
export const TONE_CLASS: Record<Tone, string> = {
  neutral: 'bg-page text-muted',
  info: 'bg-[#E8F0FC] text-[#1C4F96]',
  warn: 'bg-mango-soft text-[#7A4B00]',
  good: 'bg-leaf-soft text-deep',
  bad: 'bg-tomato-soft text-tomato-text',
};

export const TONE_DOT: Record<Tone, string> = {
  neutral: 'bg-muted',
  info: 'bg-[#2F6FD0]',
  warn: 'bg-mango',
  good: 'bg-leaf',
  bad: 'bg-tomato',
};
