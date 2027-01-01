create table public.paused_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  slot text not null check (slot in ('Personal','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')),
  plan_id uuid,
  token uuid not null,
  snapshot jsonb not null check (jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=196608),
  primary key (user_id,slot),
  check ((slot='Personal') = (plan_id is null))
);
alter table public.paused_sessions enable row level security;
revoke all on public.paused_sessions from public,anon,authenticated;
grant select,insert,delete on public.paused_sessions to authenticated;
create policy own_pauses on public.paused_sessions for all to authenticated
  using (auth.uid()=user_id) with check (auth.uid()=user_id);
-- A replacement week must not inherit another plan's drafts.
create function public.remove_old_pauses() returns trigger language plpgsql
set search_path='' as $$
begin
  delete from public.paused_sessions where user_id=old.user_id and plan_id=old.plan_id;
  return new;
end $$;
revoke all on function public.remove_old_pauses() from public,anon,authenticated;
create trigger clear_replaced_pauses after update of plan_id on public.training_weeks
  for each row when (old.plan_id is distinct from new.plan_id) execute function public.remove_old_pauses();
notify pgrst,'reload schema';
