-- One active week per member. Replacing it leaves completed workout history intact.
create table public.training_weeks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_id uuid not null,
  sessions jsonb not null check (jsonb_typeof(sessions)='array' and jsonb_array_length(sessions) between 1 and 7 and octet_length(sessions::text)<=32000),
  completed text[] not null default '{}' check (cardinality(completed)<=7)
);
alter table public.training_weeks enable row level security;
revoke all on public.training_weeks from public,anon,authenticated;
grant select,insert,update on public.training_weeks to authenticated;
create policy own_week on public.training_weeks to authenticated
using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

-- Atomic and retryable. A stale tab cannot advance a replacement plan.
create function public.finish_training_day(plan uuid, weekday text)
returns boolean language sql security invoker set search_path='' as $$
  with marked as (
    update public.training_weeks
    set completed=case when weekday=any(completed) then completed else array_append(completed,weekday) end
    where user_id=(select auth.uid()) and plan_id=plan
      and sessions @> jsonb_build_array(jsonb_build_object('day',weekday))
    returning 1
  ) select exists(select from marked)
$$;
revoke all on function public.finish_training_day(uuid,text) from public,anon;
grant execute on function public.finish_training_day(uuid,text) to authenticated;
notify pgrst,'reload schema';
