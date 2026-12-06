# StepQ pre-launch site — runbook

How the site is hosted, how to configure it, and how to run it day to day.

## Where things run

| Part | Where |
|---|---|
| Website and API (`apps/web`, Next.js; API routes under `src/app/api`) | Vercel project `stepq` (team golus-projects), functions in Mumbai (`bom1`). Deploys on every push. |
| Database | Supabase project `koagkmedvsplbgmltehk` (Mumbai), schema `stepq` |
| Email | Sent by the API after each request, through SMTP (or Resend) |

`functions/` (the earlier Firebase backend) is no longer deployed; it is kept for reference.

## Database (Supabase)

The tables are created automatically on the first request (`apps/web/src/server/schema.ts`; the
same SQL can be pasted into Supabase → SQL editor). They live in the `stepq` schema, which the
Supabase REST API does not expose, with row-level security on and no policies, so only the
server's own connection can read them. See them in Supabase → Table Editor → schema `stepq`:

| Table | What |
|---|---|
| `waitlist` | Everyone who joined, their position and reserved username |
| `team_applications` | Join-the-team applications, résumé PDF included |
| `ambassador_applications` | Ambassador applications (`status` pending / approved) |
| `backings` | Fund StepQ backings (`status` pending / verified, `wall_name` when on the wall, `razorpay_order_id` / `razorpay_payment_id`) |
| `founder_messages` | Connect-with-the-founder messages |
| `mail` | Every email sent or waiting (`status` queued / sent / failed, `last_error`) |
| `stats` | The live waitlist count |
| `rate_limits`, `requests`, `chunks` | Internal (abuse limits, retry safety, large uploads) |
| `admins` | Who may sign in to `/admin` (see below) |

## Website environment (Vercel → stepq → Settings → Environment Variables)

| Variable | Value |
|---|---|
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` |
| `DATABASE_URL` (**Sensitive**) | Supabase → Connect → **Transaction pooler**: `postgresql://postgres.koagkmedvsplbgmltehk:<password>@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`. The direct `db.…supabase.co` host is IPv6-only and does not work from Vercel. If the password has `@ : / ? #` in it, URL-encode it. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (**Sensitive**) | The mailbox `connect@stepq.in`'s SMTP settings, e.g. Google Workspace `smtp.gmail.com` / `465` / `connect@stepq.in` / an app password; Zoho `smtp.zoho.in` / `465`; Hostinger `smtp.hostinger.com` / `465`. |
| `RESEND_API_KEY` (optional, **Sensitive**) | Instead of SMTP: a Resend key for the verified domain `stepq.in`. |
| `SITE_URL` (optional) | Public URL used in emailed links. Default `https://stepq.in`. |
| `MAIL_FROM`, `FOUNDER_INBOX` (optional) | Defaults `StepQ <connect@stepq.in>` and `connect@stepq.in`. |
| `ACTION_SIGNING_SECRET` (optional, **Sensitive**) | Signs the emailed Approve / Verify / reserve / résumé links. Default: derived from `DATABASE_URL`. Changing it (or the database password) voids links already sent. |
| `AMBASSADOR_KIT_URL` (optional) | Link in the ambassador approval email. |
| `SUPABASE_ANON_KEY` | For the admin sign-in: Supabase → Project Settings → API Keys → the **anon** (or **publishable**) key. This key is public by design; never add the `service_role` / secret key. `SUPABASE_URL` is optional (default: `https://<project-ref>.supabase.co` from `DATABASE_URL`). |
| `RAZORPAY_KEY_ID` | Fund StepQ payments: Razorpay → Account & Settings → API Keys, `rzp_test_…` while testing, `rzp_live_…` once live. Can be the same keys the app uses (`supabase secrets` `RAZORPAY_KEY_ID`). Without the id and secret, Pay on /fund says payments are not available. |
| `RAZORPAY_KEY_SECRET` (**Sensitive**) | The secret that goes with the key id. Only the server sees it. |
| `RAZORPAY_WEBHOOK_SECRET` (**Sensitive**) | The secret typed in when adding the site's webhook (see "Razorpay for Fund StepQ" below). |
| `NEXT_PUBLIC_PREVIEW_MODE` | **Remove** for the live site. `1` = demo build with no backend (banner, noindex). |

Changes apply to new deployments: redeploy after editing (Deployments → ⋯ → Redeploy).

Without SMTP or Resend set, emails wait in the `mail` table (`queued`) and go out after the next
form submission once a transport is configured. A failed send is retried by later submissions
after 5, 15, 45, 135 and 405 minutes, then marked `failed`. To send failed mail again (e.g. after
fixing the email settings), run in Supabase → SQL editor:

```sql
update stepq.mail set status = 'queued', attempts = 0, created_at = now() where status = 'failed';
```

**Recommended email setup: Resend.** The GoDaddy Microsoft 365 mailbox blocks the simple
password login the site would use (error `535 5.7.3`). In Resend add the domain `stepq.in`, copy
its DNS records into GoDaddy → DNS (keep the existing MX/TXT records), verify, create a
sending-only API key, and set it as `RESEND_API_KEY` in Vercel (Production, Sensitive). Then
redeploy. Mail is sent from `connect@stepq.in`; the mailbox itself must still be able to *receive*
mail (GoDaddy → Email & Office shows a warning until it can).

## Razorpay for Fund StepQ

Pay on `/fund` opens a Razorpay order for the amount and pays it in Razorpay Checkout (UPI,
cards, net banking, wallets). The server checks Checkout's signature and asks Razorpay that the
payment is captured before it marks the backing `verified` (on the wall if they opted in) and
emails the founder. There is no UPI QR code or "I've paid" step any more.

1. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in Vercel (above) and redeploy.
2. Razorpay → Account & Settings → Webhooks → **Add new webhook**: URL
   `https://stepq.in/api/razorpay/webhook`, a secret (`openssl rand -hex 32`, also set as
   `RAZORPAY_WEBHOOK_SECRET` in Vercel), events **payment.authorized**, **payment.captured**
   and **order.paid**. This marks a backing paid even if the backer closes the page before
   Checkout returns. It ignores the app's orders, and the app's webhook ignores the site's.
3. Test with `rzp_test_…` keys first (Razorpay's test UPI id `success@razorpay`), then switch to
   live keys.

## Admin dashboard (`/admin`)

`stepq.in/admin` opens on **Stats** (new records per day for every table, statuses, and website
visits and clicks), and lists every row of every table in the `stepq` schema (tables added later
show up automatically) with search, filters, date ranges, sorting, a column picker, a details
panel per record, résumé downloads, and downloads (CSV or JSON; chosen columns; every row or only
the filtered ones). Records are read-only except for statuses an admin sets and who else is an
admin:

- **Job applications**: Pending for review, Contacted, Considered, Waiting confirmation, Accepted,
  Rejected.
- **Brand ambassadors**: Pending, Contacted, Approved, Rejected. Approving sends the ambassador
  welcome email the first time, as the emailed approve link does.
- **Backings**: Pending, Verified, Rejected. Verified backers who opted in show on the backers wall.
- **Mail**: Reply = Revert pending or Reverted (separate from the delivery status).

Statuses are written only through `stepq.set_status`, which checks the caller is an admin and
allows just these columns and values.

**Website clicks** (`stepq.site_events`) are counted by the site itself through `/api/track`:
the page, what was clicked (its text), and the referring site's host. No cookies, IP addresses
or user agents are stored.

**Schema changes** are applied by the app, not by hand: `apps/web/src/server/schema.ts` (site
tables) on a server's first query and `apps/web/src/server/admin/schema.ts` (policies and admin
functions) on its first `/admin` request. Both are idempotent and additive, and each is marked as
applied (a comment on the `stepq` schema / `stepq.is_admin`), so later cold starts skip the DDL.

**How access is enforced.** Sign-in is Supabase Auth (email + password). The server checks the
token with Supabase, then runs every dashboard query as Supabase's `authenticated` role with that
user's id, so Postgres row-level security decides what comes back: each `stepq` table has an
`admins_read` policy that only lets users listed in `stepq.admins` read rows. A signed-in user who
is not in that table sees nothing. The `stepq` schema stays out of the public REST API, the
browser never gets a database key, and the session cookies are `httpOnly`, scoped to `/admin`.
The policies and the `admins` table are created on the first `/admin` request
(`apps/web/src/server/admin/schema.ts`); the public site does not run that SQL.

**Set it up once:**

1. Vercel: add `SUPABASE_ANON_KEY` (table above), then redeploy.
2. Supabase → Authentication → Sign In / Providers: turn **off** "Allow new users to sign up".
3. Supabase → Authentication → Users → **Add user** → create the admin with email + password
   (tick "Auto confirm user").
4. Open `stepq.in/admin` once (it says the account has no admin access; that request creates the
   `admins` table), then in Supabase → SQL editor:

```sql
insert into stepq.admins (user_id, email)
select id, email from auth.users where email = 'connect@stepq.in';
```

That first admin is the only one added by SQL. After that, admins manage admins in the dashboard
(**Admins**, or your email at the top right for your own profile):

- **Add an admin**: a new email gets a confirmed account with the password you type there (share
  it privately; they can sign in right away). An email that already has an account keeps its own
  password.
- **Edit**: change an admin's name, sign-in email or password (leave the password empty to keep
  it). This changes their Supabase Auth account directly.
- **Delete** (tick the confirmation): removes their admin access and deletes their sign-in account.
  You cannot delete yourself, so there is always at least one admin.

These run as database functions (`stepq.add_admin`, `stepq.update_admin`, `stepq.delete_admin`)
that check the caller is an admin, so no service key is involved.
Sign-in attempts are rate limited per IP.

## App push notifications (`/admin` → Push notifications)

Admins write pushes in the dashboard (who gets it, where a tap opens, now or scheduled), and the
site sends automatic nudges on its own, all India time, at most 4 a day per person (the
goal-reached celebration always goes through):

| Kind | When | Who |
| --- | --- | --- |
| Morning kick-off | 08:00–10:00 | under 500 steps, walked in the last 3 days |
| Water | 11:30 and 16:30 | everyone |
| Evening behind / close | 18:30–20:00 | under 60% / 60–99% of goal |
| Streak at risk | 20:30–22:00 | 2+ days in a row at goal, not there yet today |
| Goal reached | as soon as it happens, 07:00–22:30 | hit the daily goal |
| Come back | 10:00–12:00 | exactly 3 or 7 days without steps |

The lines themselves are in `apps/web/src/lib/pushCopy.ts`; edit them there.

Turning it on (owner, once):

1. Firebase console → the StepQ project → Project settings → Service accounts → **Generate new
   private key**. Paste the whole JSON into Vercel as `FIREBASE_SERVICE_ACCOUNT` (Production
   only, sensitive). Never commit it or put it in the app.
2. Make a random secret (`openssl rand -hex 32`) and set it as `CRON_SECRET` in Vercel **and**
   as a GitHub repository secret `CRON_SECRET`. The **Push scheduler** workflow then calls
   `/api/cron/push` every 15 minutes; without the secret it skips.
3. Redeploy. Send yourself a test: Push notifications → Who gets it: One person → your app
   username.

Sends are logged in `push_campaigns` (admin pushes, with delivered/failed counts) and
`push_sends` (one row per nudge per person per day). Tokens Firebase reports as dead
(uninstalled, signed out) are removed from `app.push_tokens`.

## Domain

Vercel → stepq → Settings → Domains → add `stepq.in` and `www.stepq.in`, then at the registrar:
`A  @  76.76.21.21` and `CNAME  www  cname.vercel-dns.com` (use the exact values Vercel shows).

## Smoke test after a deploy

On the live site, with an inbox you control:

1. Join the waitlist → the live count goes up → reserve a username.
2. Join the team with a small PDF résumé → the alert in connect@stepq.in has a working résumé link.
3. Fund: pick ₹101, tap Pay and pay in Razorpay Checkout (with test keys, UPI id `success@razorpay`), and check you land on the thank-you page.
4. Apply as an ambassador.
5. Send a founder message.
6. In Supabase → Table Editor (schema `stepq`), check one row in each table and that `mail` rows read `sent`.
7. Open the Approve link from the ambassador alert and confirm it. Check the backing alert says it was paid through Razorpay and the backer appears on the home page wall.
8. Delete the test rows afterwards.

## Day to day

- **Backings**: Razorpay payments verify themselves; the alert email lists the Razorpay payment id. Older UPI backings can still be verified from their emailed "Verify" link, or by setting the status in `/admin`.
- **Approve an ambassador**: open the "Approve" link in the application email and press **Confirm**. The applicant gets the approval email.
- Links are single-use in effect (confirming twice does nothing) and expire after 30 days.
- **See or export records**: `stepq.in/admin` (Download CSV on each table), or the Supabase Table Editor.

## Tests

- `pnpm test` — unit tests. Server tests need a Postgres: `TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/stepq_test pnpm --filter web test`.
- `pnpm e2e` — Playwright against a production build and a local Postgres (`stepq_e2e`).
