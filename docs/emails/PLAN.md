# StepQ member emails: what to send, and when

Status: built. Templates are in `packages/emails`; the triggers are in
`apps/web/src/server/email/lifecycle.ts`, run every 15 minutes by `/api/cron/email`
(`.github/workflows/email-cron.yml`). Nothing is queued until `LIFECYCLE_EMAILS=on` is set on
Vercel (see §5).

## 1. What the research says

| Finding                                                                                                                                                                                                                             | Source                                                                                                                                                                                                                               | What it means for StepQ                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Welcome emails are opened far more than any other email (roughly 4x a normal campaign) and should go out immediately.                                                                                                               | [Constant Contact 2026](https://community.constantcontact.com/empowerment-hub/post/welcome-email-benchmarks-why-they-get-4x-the-opens-2026-data-PFyIToDw7b0vVX7), [Stripo](https://research.stripo.email/welcome-email-open-rates)   | Send Welcome within 5 minutes and make it do real work: the 3 setup steps.                                                                                      |
| Strava's onboarding is 4 emails: welcome (day 0), features (day 2), get the app (day 7), record an activity (day 18).                                                                                                               | [Sequenzy: Strava](https://www.sequenzy.com/email-examples/brands/strava)                                                                                                                                                            | Our onboarding is shorter because the app does the onboarding: 1 welcome + 2 _conditional_ nudges (day 1, day 3) that skip if the member already did the thing. |
| Top subscription apps earn 13.2% of revenue from email vs 4.3% median; the gap is lifecycle flows, not just a sign-up confirmation. Dunning: day 1, 3, 7 then stop. Win-back at 30/60/90 days then suppress.                        | [Adapty: 5 emails every subscription app should send](https://adapty.io/blog/subscription-app-email-sequences/)                                                                                                                      | Pro gets welcome, renewal reminder (yearly), billing issue (day 0/3/7) and ended. Win-back for lapsed walkers at day 14 and 30, then stop.                      |
| Gmail/Yahoo bulk-sender rules (5,000+/day): SPF **and** DKIM, DMARC (p=none minimum, aligned From), one-click unsubscribe (RFC 8058) for marketing mail only, honour unsubscribes within 48 h, spam rate under 0.1% and never 0.3%. | [Gmail sender guidelines FAQ](https://support.google.com/a/answer/14229414)                                                                                                                                                          | Lifecycle mail needs `List-Unsubscribe` + `List-Unsubscribe-Post` headers. Transactional mail is exempt. Set up DMARC before launch.                            |
| DPDP Act 2023 s.9(3) forbids tracking, behavioural monitoring and targeted advertising directed at children (under 18); DPDP Rules 2025 were notified in Nov 2025.                                                                  | [PIB: DPDP Rules 2025](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf), [LiveLaw](https://www.livelaw.in/amp/top-stories/digital-personal-data-protection-rules-2025-notified-309928) | Under-18 members get **account email only**. No nudges, summaries or win-backs. (Worth confirming with your lawyer; this is the cautious reading.)              |

Product-manager view: the job of email at StepQ is **not** daily engagement (push does that, in
the moment). Email does three jobs push can't: (1) things that must be on record (security,
consent, billing, deletion), (2) reaching people who turned push off or stopped opening the app,
and (3) a weekly "mirror" that makes progress feel real. Everything else stays in push.

## 2. Rules every email follows

1. **Push first, email second.** Streak-at-risk, water reminders, QRun starting, likes and replies
   are push only. Email arrives the next morning or not at all.
2. **Frequency cap** for lifecycle mail: at most 1 a day and 3 a week per member. Transactional
   mail doesn't count and is never held back.
3. **Send times (IST):** summaries 8:00 am Monday; nudges 6:30 pm (after work, before the evening
   walk); never 10 pm to 7 am.
4. **Skip if already done.** Every nudge re-checks its condition at send time (e.g. connectSteps
   is dropped if steps synced since it was queued).
5. **Under 18: account mail only** (the "Under 18" column below).
6. **Two kinds:**
   - _Transactional_: about the member's own account, plan or consent. Always sent. No
     unsubscribe link (the footer says why they got it).
   - _Lifecycle_: tips, summaries, social, results. Has a preference key, an unsubscribe link and
     a "choose which emails" link in the footer, and must carry one-click unsubscribe headers.
7. **Brand:** Leaf header, Deep buttons, Mint/Mango/Tomato callouts, Fredoka headings and Nunito
   body, Piko (happy, cheer or nudge). Pro emails use "Kadam Gold": night-green header with gold
   rule, PRO pill and gold buttons, matching the app's Pro look. Sign-off "Chalo, chalte hain."

## 3. The emails

20 member emails. Subjects are under 60 characters so they don't cut off on phones.

### Account and security

| Email                   | Subject (sample)                           | Type                             | Trigger                                                                   | When                                                                       | Skip if                                           | Under 18 | Preview                                    |
| ----------------------- | ------------------------------------------ | -------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------- | -------- | ------------------------------------------ |
| `authConfirmSignup`     | Confirm your email for StepQ               | Transactional · sent by Supabase | Sign-up with email and password (Supabase Auth "Confirm signup")          | Immediately                                                                | Signed up with Google or Apple (already verified) | Yes      | [view](previews/authConfirmSignup.png)     |
| `authResetPassword`     | Reset your StepQ password                  | Transactional · sent by Supabase | A03 Forgot password (Supabase Auth "Reset password")                      | Immediately                                                                | —                                                 | Yes      | [view](previews/authResetPassword.png)     |
| `authEmailChange`       | Confirm your new email for StepQ           | Transactional · sent by Supabase | Member changes their email (Supabase Auth "Change email address")         | Immediately, to the new address                                            | —                                                 | Yes      | [view](previews/authEmailChange.png)       |
| `passwordChanged`       | Your StepQ password was changed            | Transactional · sent by Supabase | Password changed (Supabase Auth security notification "Password changed") | Immediately                                                                | —                                                 | Yes      | [view](previews/passwordChanged.png)       |
| `accountDeleted`        | Your StepQ account has been deleted        | Transactional                    | New row in app.deleted_accounts (written by app.delete_my_account())      | Immediately (email is read from app.deleted_accounts, the profile is gone) | —                                                 | Yes      | [view](previews/accountDeleted.png)        |
| `parentConsentReminder` | Reminder: Aarav is waiting for your answer | Transactional                    | app.parental_consents still pending                                       | Once, 4 days after the first request (3 days left)                         | Parent already answered; Account deleted          | Yes      | [view](previews/parentConsentReminder.png) |
| `parentConsentGranted`  | Thank you. Aarav can now use StepQ         | Transactional                    | Parent grants consent on stepq.in/parent-consent                          | Immediately, to the parent (a record of their consent)                     | —                                                 | Yes      | [view](previews/parentConsentGranted.png)  |

### Onboarding

| Email          | Subject (sample)               | Type               | Trigger                                           | When                           | Skip if                                                        | Under 18 | Preview                           |
| -------------- | ------------------------------ | ------------------ | ------------------------------------------------- | ------------------------------ | -------------------------------------------------------------- | -------- | --------------------------------- |
| `welcome`      | Welcome to StepQ, Riya!        | Transactional      | Profile created (A11 All set) and email confirmed (Google or Apple sign-up counts) | Immediately (within 5 minutes) | Under 18 and parent consent still pending (send after consent) | Yes      | [view](previews/welcome.png)      |
| `connectSteps` | Piko can’t see your steps yet  | Lifecycle (`tips`) | No app.daily_steps rows 24 h after sign-up        | Day 1, 6:30 pm IST             | Any steps synced; Under 18                                     | No       | [view](previews/connectSteps.png) |
| `findFriends`  | Walking is better with friends | Lifecycle (`tips`) | No accepted app.friendships 3 days after sign-up  | Day 3, 6:30 pm IST             | Has a friend or a pending request; Under 18                    | No       | [view](previews/findFriends.png)  |

### Engagement

| Email             | Subject (sample)                            | Type                     | Trigger                                                                                 | When                                                    | Skip if                                                                               | Under 18 | Preview                              |
| ----------------- | ------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------- | ------------------------------------ |
| `weeklySummary`   | Riya, you walked 61,240 steps last week     | Lifecycle (`weekly`)     | Weekly cron over last Monday–Sunday (IST) of app.daily_steps                            | Monday 8:00 am IST                                      | Zero steps last week (send winBack instead); Signed up less than 5 days ago; Under 18 | No       | [view](previews/weeklySummary.png)   |
| `milestone`       | 30-day streak! 🎉                           | Lifecycle (`milestones`) | First 10K day; streak hits 7, 30, 100, 365; lifetime steps hit 1 lakh, 10 lakh, 1 crore | Next morning, 8:00 am IST (push goes out at the moment) | Another milestone mail in the last 3 days; Under 18                                   | No       | [view](previews/milestone.png)       |
| `friendRequest`   | Kabir Mehta wants to walk with you on StepQ | Lifecycle (`social`)     | app.friendships pending for 24 h and addressee has not opened the app                   | At most one a day (a digest, not one per request)       | Request accepted or declined; Another friend-request email in the last 20 h; Under 18 | No       | [view](previews/friendRequest.png)   |
| `challengeResult` | You won in November Monsoon Walk!           | Lifecycle (`challenges`) | A challenge the member joined (app.challenge_entries) closes                            | Morning after it closes, 9:00–12:00 IST                 | No steps in the challenge; Under 18                                                   | No       | [view](previews/challengeResult.png) |
| `winBack`         | Piko misses you, Riya                       | Lifecycle (`tips`)       | No steps synced and no app open for 14 days                                             | Day 14 and day 30 of inactivity, 6:30 pm IST. Then stop | Came back; Already got 2 win-backs this lapse; Under 18                               | No       | [view](previews/winBack.png)         |

### StepQ Pro

| Email                | Subject (sample)                                | Type          | Trigger                                                                           | When                                                    | Skip if                                                                       | Under 18 | Preview                                 |
| -------------------- | ----------------------------------------------- | ------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------- | -------- | --------------------------------------- |
| `welcomePro`         | Welcome to StepQ Pro, Riya 👑                   | Transactional | app.profiles.plan changes free → pro (App Store purchase or admin grant)          | Immediately                                             | Plan was Pro in the last 30 days (a renewal after a lapse: no repeat welcome) | Yes      | [view](previews/welcomePro.png)         |
| `proRenewalReminder` | Your StepQ Pro renews on 28 Nov 2027            | Transactional | Yearly app.store_subscriptions with auto_renew = true                             | 7 days before expires_at, 10:00 am IST                  | Monthly plan (Apple already notifies); auto_renew = false                     | Yes      | [view](previews/proRenewalReminder.png) |
| `proBillingIssue`    | Action needed: we couldn’t renew your StepQ Pro | Transactional | App Store Server Notification DID_FAIL_TO_RENEW (appstore-notifications function) | Day 0, then day 3 and day 7 if still failing. Then stop | Renewal recovered (DID_RENEW)                                                 | Yes      | [view](previews/proBillingIssue.png)    |
| `proEnded`           | Your StepQ Pro has ended                        | Transactional | app.profiles.plan changes pro → free (EXPIRED, REFUND, REVOKE or admin)           | Immediately                                             | Account deleted                                                               | Yes      | [view](previews/proEnded.png)           |
| `qrunHostApproved`   | You can now host QRuns on StepQ                 | Transactional | Admin sets app.profiles.qrun_host = true                                          | Immediately                                             | —                                                                             | Yes      | [view](previews/qrunHostApproved.png)   |

The 7 existing website emails (waitlist reserve link, parent consent request, ambassador and team
alerts, founder message, backing alert, ambassador approved) are unchanged.

### Considered and left out

| Email                                | Why not                                                                                      |
| ------------------------------------ | -------------------------------------------------------------------------------------------- |
| Streak at risk / goal reminder       | Time-critical: push at 7 pm works, an email is too late and too frequent.                    |
| Every like, reply, water reminder    | Push and the in-app inbox. As email it would break the frequency cap and feel spammy.        |
| Payment receipt / invoice            | Apple sends the receipt for App Store purchases. Add one when Android or web payments exist. |
| New sign-in from a new device        | Supabase doesn't expose sign-in events cheaply yet; revisit with Supabase auth hooks.        |
| Data export ready                    | Export is instant in the app today.                                                          |
| Monthly newsletter / product updates | Marketing. Add later as its own `news` preference, opt-in, adults only.                      |

## 4. How the triggers work (built)

`runLifecycleEmails()` in `apps/web/src/server/email/lifecycle.ts` reads the app's tables in
Supabase with the website's own database connection, the same way the push nudges do. No
Supabase migration or database trigger is needed: it polls. On each run it:

1. Does nothing unless `LIFECYCLE_EMAILS=on`.
2. Records when it first ran (`stepq.email_meta.started_at`). Sign-ups, deletions, plan changes,
   friend requests and challenges from before then never get an email, so switching it on doesn't
   mail every existing member.
3. Runs each job that is inside its India-time window (the "When" column), claims each email in
   `stepq.email_sends` (one row per member, email and key, such as the week), and queues it in
   `stepq.mail`. The existing sender then delivers it through Resend.
4. Skips under-18s and anyone who opted out for lifecycle email. It caps each member at 1 a day and
   3 a week (most important first: weekly summary, challenge result, milestone, friend request,
   then nudges), and adds `List-Unsubscribe` and `List-Unsubscribe-Post` headers.

| Email                                                                                        | How it's detected                                                                                                     |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| welcome                                                                                      | New `app.profiles` row with a confirmed email or a Google/Apple sign-in (under-18s after a parent grants consent)                               |
| accountDeleted                                                                               | New `app.deleted_accounts` row                                                                                        |
| welcomePro, proEnded, qrunHostApproved                                                       | `app.profiles.plan` / `qrun_host` changed since the last run (`stepq.email_state`)                                    |
| parentConsentGranted                                                                         | Sent straight from the parent's "Yes" on stepq.in/parent-consent                                                      |
| parentConsentReminder                                                                        | Still pending 4 days after the request. The reminder carries a fresh link, because only the old link's hash is stored |
| proBillingIssue                                                                              | An App Store subscription that lapsed while still set to auto-renew (Apple's billing retry), on day 0, 3 and 7        |
| proRenewalReminder                                                                           | A yearly App Store plan renewing in 7 days                                                                            |
| weeklySummary, milestone, challengeResult, winBack, connectSteps, findFriends, friendRequest | Computed from `app.daily_steps`, `app.friendships`, `app.challenges` / `challenge_entries` and `app.push_tokens`      |
| Supabase Auth emails                                                                         | Sent by Supabase itself (§5)                                                                                          |

Tables the website creates for itself in the `stepq` schema (admins can read them on the dashboard):
`email_sends` (log), `email_prefs` (choices), `email_state` (last plan seen), `email_meta`.

**Preferences and unsubscribe.** Every lifecycle email links to `stepq.in/email/preferences`
with a signed token (valid 2 years, no sign-in needed). There, members turn off tips, weekly,
milestones, friend requests or challenge results, or all of them. Mail apps' one-click
unsubscribe POSTs to `/api/email/unsubscribe`. Opening that link in a browser only shows the page,
so link scanners can't unsubscribe anyone. Account emails can't be turned off.

**Known approximations.** The challenge rank counts steps on the challenge's days, India time. A
billing issue is inferred from Apple's data, not from the `DID_FAIL_TO_RENEW` webhook itself.
Buttons open `APP_URL` (default stepq.in) until the app has deep links.

## 5. Switching it on

1. **Resend domain:** verify `stepq.in` in Resend (SPF, DKIM) and add a DMARC record (`p=none`
   to start).
2. **Vercel (stepq project) → Environment Variables:** `RESEND_API_KEY`, `MAIL_FROM` (for example
   `StepQ <connect@stepq.in>`), and optionally `APP_URL` (a page that opens the app or its store
   listing). Then set `LIFECYCLE_EMAILS=on` and redeploy. `CRON_SECRET` is already used by the
   push scheduler, and the email scheduler reuses it.
3. **Supabase → Authentication → SMTP:** host `smtp.resend.com`, port 465, user `resend`,
   password = the Resend key. Then paste `packages/emails/supabase-auth/*.html` into Email
   Templates (confirm signup, reset password, change email, and the "Password changed" security
   notification, which needs turning on). Regenerate them with
   `pnpm --filter @stepq/emails export:supabase`.
4. Check the first run: the scheduler calls `/api/cron/email` every 15 minutes. The response
   lists what was queued. Check Admin → Mail and Member email log.

## 6. Roll-out and what to measure

| Phase                       | Emails                                                                                               | Measure                                                                                         |
| --------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1 (launch)                  | Supabase auth 3, welcome, passwordChanged, accountDeleted, parent consent 2, Pro 4, qrunHostApproved | Delivery rate, bounces, spam complaints (<0.1%)                                                 |
| 2 (after preferences exist) | connectSteps, findFriends, weeklySummary                                                             | Day-7 activation (steps synced + 1 friend), weekly open rate, unsubscribe rate (<0.5% per send) |
| 3                           | milestone, friendRequest, challengeResult, winBack                                                   | Day-30 retention of emailed vs held-out group (keep 10% as control)                             |

## 7. Before sending anything for real

- [ ] Add a registered business/postal address to the footer (Gmail/CAN-SPAM best practice for
      lifecycle mail).
- [ ] Confirm the under-18 rule and the 180-day retention wording with your lawyer.
- [ ] Replace the sample `https://stepq.in/app/...` links with your real deep links
      (App Links / Universal Links).
- [ ] Check the sign-off ("Team StepQ") and copy tone.
