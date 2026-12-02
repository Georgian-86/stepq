-- Runs StepQ's email and push schedulers from Supabase, every 15 minutes.
--
-- Why: GitHub's scheduled workflows are "best effort" and, for this repo, only ran about twice a
-- day, so welcome emails and push nudges went out hours late. Supabase's pg_cron runs on time.
-- The GitHub workflows can stay as a backup: a second call does no harm (each email and push is
-- claimed once).
--
-- How to run (once), in Supabase → SQL Editor → New query:
--   1. Replace PASTE_CRON_SECRET_HERE below with the CRON_SECRET value from Vercel
--      (stepq project → Settings → Environment Variables).
--   2. Click Run. Running it again is safe: it updates the secret and the two jobs.
-- The secret is kept in Supabase Vault (encrypted), never in a table the app or the website can read.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
declare
  secret text := 'PASTE_CRON_SECRET_HERE';
  existing uuid;
begin
  if secret = 'PASTE_CRON_SECRET_HERE' or length(secret) < 16 then
    raise exception 'Paste your CRON_SECRET from Vercel into this file first.';
  end if;
  select id into existing from vault.secrets where name = 'stepq_cron_secret';
  if existing is null then
    perform vault.create_secret(secret, 'stepq_cron_secret', 'Bearer token for stepq.in/api/cron/*');
  else
    perform vault.update_secret(existing, secret);
  end if;
end $$;

-- Re-running replaces the jobs with the same names.
select cron.schedule(
  'stepq-email',
  '7,22,37,52 * * * *',
  $job$
  select net.http_get(
    url := 'https://stepq.in/api/cron/email',
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'stepq_cron_secret')),
    timeout_milliseconds := 60000
  )
  $job$
);

select cron.schedule(
  'stepq-push',
  '*/15 * * * *',
  $job$
  select net.http_get(
    url := 'https://stepq.in/api/cron/push',
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'stepq_cron_secret')),
    timeout_milliseconds := 60000
  )
  $job$
);

-- Check it: after 15 minutes, the last runs and their HTTP status (200 = fine, 404 = wrong secret).
--   select j.jobname, d.status, d.return_message, d.start_time
--     from cron.job_run_details d join cron.job j using (jobid)
--    order by d.start_time desc limit 10;
--   select status_code, content, created from net._http_response order by created desc limit 10;
