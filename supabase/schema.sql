-- LockedIn database setup for Supabase.
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run again: it only creates what is missing.

-- ============================================================
-- Profiles: one row per account
-- ============================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  name text not null default '',
  avatar text not null default '🦁',
  color text not null default '#4da3ff',
  photo text,                                   -- small jpeg data URL
  tagline text not null default '',
  privacy jsonb not null default '{"weight": true, "photos": false, "calories": true}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================
-- Friendships (requests and accepted friends)
-- ============================================================
create table if not exists public.friendships (
  requester uuid not null references public.profiles (id) on delete cascade,
  addressee uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);

-- ============================================================
-- Squads (groups) and members
-- ============================================================
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  emoji text not null default '🏋️',
  code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  owner uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- ============================================================
-- Battles and their chat
-- ============================================================
create table if not exists public.battles (
  id text primary key,
  type text not null check (type in ('lockedin', 'liftoff', 'prshowdown', 'consistency')),
  a uuid not null references public.profiles (id) on delete cascade,  -- challenger
  b uuid not null references public.profiles (id) on delete cascade,  -- opponent
  start_date date not null,
  weeks int not null check (weeks in (1, 2, 4)),
  lift_id text,
  lift_metric text check (lift_metric in ('pct', 'ratio')),
  created_at timestamptz not null default now(),
  check (a <> b)
);

create table if not exists public.battle_messages (
  id text primary key,
  battle_id text not null references public.battles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  text text not null default '' check (char_length(text) <= 280),
  img text,
  created_at timestamptz not null default now()
);
create index if not exists battle_messages_battle on public.battle_messages (battle_id, created_at);

-- ============================================================
-- Each user's logged data, split by what friends may see
-- ============================================================
-- details: sex, age, height, activity, goal (friends/squad/opponents; needed for fair strength scores)
-- training: workouts, split, custom exercises, manual PRs  (friends/squad/opponents can see)
-- body:     body weight entries                             (visible only if privacy.weight)
-- nutrition: food log                                      (visible only if privacy.calories)
-- private_data: settings, saved foods, in-progress workout (owner only)
create table if not exists public.details (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
create table if not exists public.training (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
create table if not exists public.body (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
create table if not exists public.nutrition (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
create table if not exists public.private_data (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- ============================================================
-- Public stats for the global leaderboard
-- ============================================================
create table if not exists public.public_stats (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  score int not null default 0,
  change int not null default 0,
  dots int not null default 0,
  wins int not null default 0,
  losses int not null default 0,
  streak int not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists public_stats_score on public.public_stats (score desc);
create index if not exists public_stats_dots on public.public_stats (dots desc);
create index if not exists public_stats_wins on public.public_stats (wins desc);

-- ============================================================
-- Who may see whom
-- ============================================================
create or replace function public.are_friends(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester = x and addressee = y) or (requester = y and addressee = x))
  );
$$;

create or replace function public.share_group(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from group_members m1 join group_members m2 on m1.group_id = m2.group_id
    where m1.user_id = x and m2.user_id = y
  );
$$;

create or replace function public.share_battle(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from battles where (a = x and b = y) or (a = y and b = x));
$$;

-- viewer can see owner's training data / profile details
create or replace function public.can_see(viewer uuid, owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select viewer = owner or are_friends(viewer, owner) or share_group(viewer, owner) or share_battle(viewer, owner);
$$;

create or replace function public.privacy_allows(owner uuid, field text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (privacy ->> field)::boolean from profiles where id = owner), false);
$$;

create or replace function public.in_group(g uuid, u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = u);
$$;

-- ============================================================
-- Row level security
-- ============================================================
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.battles enable row level security;
alter table public.battle_messages enable row level security;
alter table public.details enable row level security;
alter table public.training enable row level security;
alter table public.body enable row level security;
alter table public.nutrition enable row level security;
alter table public.private_data enable row level security;
alter table public.public_stats enable row level security;

-- profiles (username, name, avatar only): any signed-in user can read, to find friends and show the leaderboard; only you edit yours
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (true);
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- friendships: both people see it; requester creates; addressee accepts; either removes
drop policy if exists fr_read on public.friendships;
create policy fr_read on public.friendships for select to authenticated using (auth.uid() in (requester, addressee));
drop policy if exists fr_insert on public.friendships;
create policy fr_insert on public.friendships for insert to authenticated with check (requester = auth.uid() and status = 'pending');
drop policy if exists fr_update on public.friendships;
create policy fr_update on public.friendships for update to authenticated using (addressee = auth.uid()) with check (addressee = auth.uid());
drop policy if exists fr_delete on public.friendships;
create policy fr_delete on public.friendships for delete to authenticated using (auth.uid() in (requester, addressee));

-- groups: members read; you create groups you own; owner renames/deletes
drop policy if exists groups_read on public.groups;
create policy groups_read on public.groups for select to authenticated using (in_group(id, auth.uid()) or owner = auth.uid());
drop policy if exists groups_insert on public.groups;
create policy groups_insert on public.groups for insert to authenticated with check (owner = auth.uid());
drop policy if exists groups_update on public.groups;
create policy groups_update on public.groups for update to authenticated using (owner = auth.uid());
drop policy if exists groups_delete on public.groups;
create policy groups_delete on public.groups for delete to authenticated using (owner = auth.uid());

-- group members: members see each other; you add yourself only to groups you own (others join by code via join_group); you can leave
drop policy if exists gm_read on public.group_members;
create policy gm_read on public.group_members for select to authenticated using (in_group(group_id, auth.uid()));
drop policy if exists gm_insert on public.group_members;
create policy gm_insert on public.group_members for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from groups g where g.id = group_id and g.owner = auth.uid()));
drop policy if exists gm_delete on public.group_members;
create policy gm_delete on public.group_members for delete to authenticated using (user_id = auth.uid());

-- battles: the two fighters see it; you can only start one against a friend
drop policy if exists battles_read on public.battles;
create policy battles_read on public.battles for select to authenticated using (auth.uid() in (a, b));
drop policy if exists battles_insert on public.battles;
create policy battles_insert on public.battles for insert to authenticated
  with check (a = auth.uid() and (are_friends(a, b) or share_group(a, b)));
drop policy if exists battles_delete on public.battles;
create policy battles_delete on public.battles for delete to authenticated using (auth.uid() in (a, b));

-- battle chat: fighters read and post as themselves
drop policy if exists bm_read on public.battle_messages;
create policy bm_read on public.battle_messages for select to authenticated
  using (exists (select 1 from battles b where b.id = battle_id and auth.uid() in (b.a, b.b)));
drop policy if exists bm_insert on public.battle_messages;
create policy bm_insert on public.battle_messages for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from battles b where b.id = battle_id and auth.uid() in (b.a, b.b)));

-- logged data
drop policy if exists details_read on public.details;
create policy details_read on public.details for select to authenticated using (can_see(auth.uid(), user_id));
drop policy if exists training_read on public.training;
create policy training_read on public.training for select to authenticated using (can_see(auth.uid(), user_id));
drop policy if exists body_read on public.body;
create policy body_read on public.body for select to authenticated
  using (user_id = auth.uid() or (can_see(auth.uid(), user_id) and privacy_allows(user_id, 'weight')));
drop policy if exists nutrition_read on public.nutrition;
create policy nutrition_read on public.nutrition for select to authenticated
  using (user_id = auth.uid() or (can_see(auth.uid(), user_id) and privacy_allows(user_id, 'calories')));
drop policy if exists private_read on public.private_data;
create policy private_read on public.private_data for select to authenticated using (user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['details', 'training', 'body', 'nutrition', 'private_data', 'public_stats'] loop
    execute format('drop policy if exists %I_write on public.%I', t, t);
    execute format('create policy %I_write on public.%I for insert to authenticated with check (user_id = auth.uid())', t, t);
    execute format('drop policy if exists %I_update on public.%I', t, t);
    execute format('create policy %I_update on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t, t);
  end loop;
end $$;

-- leaderboard: everyone signed in can read
drop policy if exists stats_read on public.public_stats;
create policy stats_read on public.public_stats for select to authenticated using (true);

-- ============================================================
-- Functions the app calls
-- ============================================================
-- join a squad with its invite code
create or replace function public.join_group(invite text) returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  select id into g from groups where code = upper(trim(invite));
  if g is null then raise exception 'No squad with that code'; end if;
  insert into group_members (group_id, user_id) values (g, auth.uid()) on conflict do nothing;
  return g;
end $$;

-- your rank on the global leaderboard (1 = top)
create or replace function public.my_rank(metric text) returns table (rank bigint, total bigint)
language sql stable security definer set search_path = public as $$
  with me as (select * from public_stats where user_id = auth.uid())
  select
    1 + (select count(*) from public_stats s, me where
      case metric when 'strength' then s.dots > me.dots when 'wins' then s.wins > me.wins else s.score > me.score end),
    (select count(*) from public_stats);
$$;

-- delete your own account and everything in it
create or replace function public.delete_me() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  delete from auth.users where id = auth.uid();
end $$;

-- Lets signed-in users reach the tables. The row-level security rules still decide
-- exactly which rows each person can read or change.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles, public.friendships, public.groups, public.group_members,
  public.battles, public.battle_messages, public.details, public.training,
  public.body, public.nutrition, public.private_data, public.public_stats
to authenticated;

grant execute on function public.join_group(text) to authenticated;
grant execute on function public.my_rank(text) to authenticated;
grant execute on function public.delete_me() to authenticated;

-- live battle chat
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'battle_messages') then
    alter publication supabase_realtime add table public.battle_messages;
  end if;
end $$;
