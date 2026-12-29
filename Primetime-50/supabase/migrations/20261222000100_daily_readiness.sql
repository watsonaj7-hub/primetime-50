-- One check-in per member and local calendar day. No assessment or scoring.
create table public.daily_readiness (
  user_id uuid not null references auth.users(id) on delete cascade,
  logged_on date not null,
  sleep text not null check (sleep in ('Poor','Fair','Good')),
  energy text not null check (energy in ('Low','Steady','High')),
  soreness text not null check (soreness in ('None','Mild','High')),
  discomfort boolean not null,
  primary key (user_id, logged_on)
);
alter table public.daily_readiness enable row level security;
revoke all on public.daily_readiness from public, anon, authenticated;
grant select, insert, update, delete on public.daily_readiness to authenticated;
create policy member_readiness on public.daily_readiness for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
