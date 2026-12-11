-- Push notifications (rest timer, battle passes, streak reminders) that arrive even when
-- LockedIn is closed. Run once in the Supabase SQL editor, after schema.sql.
-- Replace CRON_SECRET_HERE (at the bottom) with the same secret you saved for the send-push function.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- one row per device that allowed notifications
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  sub jsonb not null,
  -- { on, rest, battles, streak }: the owner's notification settings
  prefs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);

-- notifications waiting to be sent
create table if not exists public.push_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade, -- who receives it
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('rest', 'battles', 'streak')),
  tag text not null check (char_length(tag) <= 80),
  title text not null check (char_length(title) <= 100),
  body text not null default '' check (char_length(body) <= 240),
  send_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists push_queue_due on public.push_queue (send_at);

alter table public.push_subscriptions enable row level security;
alter table public.push_queue enable row level security;

drop policy if exists push_subs_own on public.push_subscriptions;
create policy push_subs_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- you can queue anything for yourself; for someone else only a battle alert, only if you're in a battle with them
drop policy if exists push_queue_insert on public.push_queue;
create policy push_queue_insert on public.push_queue for insert to authenticated with check (
  created_by = auth.uid()
  and send_at < now() + interval '8 days'
  and (user_id = auth.uid() or (kind = 'battles' and public.share_battle(auth.uid(), user_id)))
);
drop policy if exists push_queue_read on public.push_queue;
create policy push_queue_read on public.push_queue for select to authenticated using (created_by = auth.uid());
drop policy if exists push_queue_delete on public.push_queue;
create policy push_queue_delete on public.push_queue for delete to authenticated using (created_by = auth.uid());

grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, insert, delete on public.push_queue to authenticated;
grant all on public.push_subscriptions, public.push_queue to service_role;

-- every 2 seconds: if anything is due, ask the send-push function to send it
select cron.unschedule('send-push') where exists (select 1 from cron.job where jobname = 'send-push');
select cron.schedule('send-push', '2 seconds', $$
  select net.http_post(
    url := 'https://kriiwjwogonawursxuot.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer CRON_SECRET_HERE'),
    body := '{}'::jsonb
  )
  where exists (select 1 from public.push_queue where send_at <= now());
$$);
