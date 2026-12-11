-- Push notification check. Read-only: changes nothing and shows no secrets.
-- Run in Supabase → SQL Editor right after a test (tick a set, wait for the rest to end).
select 'devices signed up' as step, count(*)::text as result from public.push_subscriptions
union all
select 'devices with alerts off', count(*)::text from public.push_subscriptions where prefs->>'on' = 'false' or prefs->>'rest' = 'false'
union all
select 'alerts overdue, not sent', count(*)::text from public.push_queue where send_at <= now()
union all
select 'alerts waiting', count(*)::text from public.push_queue where send_at > now()
union all
select 'cron job', coalesce((select string_agg(jobname || ' every ' || schedule || case when active then ' (on)' else ' (OFF)' end, '; ') from cron.job where command ilike '%send-push%'), 'MISSING')
union all
select 'cron secret placeholder left in', case when exists (select 1 from cron.job where command ilike '%CRON_SECRET_HERE%' or command ilike '%PASTE_YOUR_CRON_SECRET%') then 'YES (not replaced)' else 'no' end
union all
select 'last cron runs', coalesce((select string_agg(status || coalesce(' ' || left(return_message, 80), ''), ' | ') from (
  select status, return_message from cron.job_run_details
  where jobid in (select jobid from cron.job where command ilike '%send-push%')
  order by start_time desc limit 3) r), 'none yet')
union all
select 'last replies from send-push (time: code: sent)', coalesce((select string_agg(to_char(created, 'HH24:MI:SS') || ': ' || coalesce(status_code::text, 'ERR') || ': ' || left(coalesce(content::text, error_msg, ''), 100), ' | ') from (
  select created, status_code, content, error_msg from net._http_response order by created desc limit 10) h), 'none yet');
