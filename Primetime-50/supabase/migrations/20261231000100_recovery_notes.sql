-- Timed-only personal sessions also have a client-generated session UUID.
create table public.recovery_notes (
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null,
  exercise_name text not null check (length(trim(exercise_name)) between 1 and 200),
  feeling text not null check (feeling in ('','Fresh','Tired','Exhausted')),
  session_note text not null check (length(session_note) <= 600),
  exercise_note text not null check (length(exercise_note) <= 600),
  created_at timestamptz not null default now(),
  primary key (user_id,session_id,exercise_name)
);
create index recovery_latest on public.recovery_notes(user_id,exercise_name,created_at desc);
alter table public.recovery_notes enable row level security;
revoke all on public.recovery_notes from public, anon, authenticated;
grant select,insert,update on public.recovery_notes to authenticated;
create policy own_recovery on public.recovery_notes to authenticated
  using(user_id = (select auth.uid())) with check(user_id = (select auth.uid()));

create function public.latest_recovery_notes()
returns table(exercise_name text, feeling text, session_note text, exercise_note text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select distinct on (n.exercise_name) n.exercise_name,n.feeling,n.session_note,n.exercise_note,n.created_at
  from public.recovery_notes n
  where n.user_id = (select auth.uid()) and (n.feeling<>'' or n.session_note<>'' or n.exercise_note<>'')
  order by n.exercise_name,n.created_at desc,n.session_id desc
$$;
revoke all on function public.latest_recovery_notes() from public, anon;
grant execute on function public.latest_recovery_notes() to authenticated;
notify pgrst, 'reload schema';
