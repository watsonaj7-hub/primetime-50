alter table public.body_metrics
  add column chest_cm numeric check (chest_cm > 0 and chest_cm <= 350),
  add column hips_cm numeric check (hips_cm > 0 and hips_cm <= 350),
  add column arm_cm numeric check (arm_cm > 0 and arm_cm <= 350),
  add column thigh_cm numeric check (thigh_cm > 0 and thigh_cm <= 350);

create table public.weight_targets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  target_kg numeric not null check (target_kg between 25 and 350)
);
alter table public.weight_targets enable row level security;
revoke all on public.weight_targets from public, anon, authenticated;
grant select,insert,update,delete on public.weight_targets to authenticated;
create policy own_target on public.weight_targets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
notify pgrst,'reload schema';
