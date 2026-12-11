-- Fixes the send-push cron job so it sends your real CRON_SECRET.
-- Replace YOUR_CRON_SECRET on the first line with the exact CRON_SECRET from
-- Edge Functions → Secrets (keep the quotes), then Run. Safe to run again later.
-- The secret is stored in Supabase Vault, not in the job's text.

do $$
declare secret text := 'YOUR_CRON_SECRET';
begin
  if secret = 'YOUR_CRON_SECRET' then raise exception 'Replace YOUR_CRON_SECRET on line 6 first'; end if;
  if exists (select 1 from vault.secrets where name = 'push_cron_secret') then
    perform vault.update_secret((select id from vault.secrets where name = 'push_cron_secret'), secret);
  else
    perform vault.create_secret(secret, 'push_cron_secret');
  end if;
end $$;

select cron.unschedule(jobid) from cron.job where command ilike '%send-push%';

select cron.schedule('send-push', '2 seconds', $$
  select net.http_post(
    url := 'https://kriiwjwogonawursxuot.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret')
    ),
    body := '{}'::jsonb
  )
  where exists (select 1 from public.push_queue where send_at <= now());
$$);

-- clear the alert that got stuck during your test
delete from public.push_queue where send_at <= now() - interval '2 minutes';
