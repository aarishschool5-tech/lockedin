-- Lets signed-in users reach the tables. The row-level security rules still decide
-- exactly which rows each person can read or change.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles, public.friendships, public.groups, public.group_members,
  public.battles, public.battle_messages, public.details, public.training,
  public.body, public.nutrition, public.private_data, public.public_stats
to authenticated;
