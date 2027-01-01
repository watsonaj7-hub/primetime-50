-- Personalised nutrition. Existing accounts keep unset activity and manual goals.
alter table public.profiles
 add column daily_activity text check (daily_activity in ('mostly_seated','on_my_feet','physical_work')),
 drop constraint profiles_primary_goal_check,
 add constraint profiles_primary_goal_check check(primary_goal in
 ('fat_loss','muscle_gain','strength','mobility','general_fitness','body_recomposition'));
grant select(daily_activity),update(daily_activity),insert(daily_activity) on public.profiles to authenticated;
alter table public.nutrition_cards add column basis text
 check (basis is null or (slot='goals' and length(basis)<=250));

-- Keep profile, activity, restrictions and equipment in the same transaction.
create or replace function public.save_foundation_profile(payload jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare uid uuid := auth.uid(); equipment text[]; restriction_values text[];
begin
  if uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if jsonb_typeof(payload) <> 'object' or
     (payload - array['daily_activity','display_name','date_of_birth','sex','unit_system','height_cm','weight_kg','waist_cm','fitness_level','primary_goal','secondary_goal','training_days_per_week','preferred_session_minutes','training_location','health_status','health_restrictions','health_notes','equipment']) <> '{}'::jsonb or
     not (payload ?& array['display_name','date_of_birth','sex','unit_system','height_cm','weight_kg','waist_cm','fitness_level','primary_goal','secondary_goal','training_days_per_week','preferred_session_minutes','training_location','health_status','health_restrictions','health_notes','equipment']) then
    raise exception 'Invalid profile fields' using errcode = '22023';
  end if;
  if payload->>'display_name' is null or length(trim(payload->>'display_name')) not between 1 and 100 or
     payload->>'date_of_birth' is null or payload->>'sex' is null or payload->>'unit_system' is null or
     payload->>'height_cm' is null or payload->>'weight_kg' is null or payload->>'fitness_level' is null or
     payload->>'primary_goal' is null or payload->>'training_days_per_week' is null or
     payload->>'preferred_session_minutes' is null or payload->>'training_location' is null or
     jsonb_typeof(payload->'equipment') <> 'array' or jsonb_typeof(payload->'health_restrictions') <> 'array' then
    raise exception 'Incomplete profile' using errcode = '22023';
  end if;
  select array_agg(value) into equipment from jsonb_array_elements_text(payload->'equipment');
  select coalesce(array_agg(value), '{}') into restriction_values from jsonb_array_elements_text(payload->'health_restrictions');
  if cardinality(equipment) is null or cardinality(equipment) not between 1 and 18 or
     cardinality(restriction_values) > 11 or
     cardinality(equipment) <> (select count(distinct v) from unnest(equipment) v) or
     cardinality(restriction_values) <> (select count(distinct v) from unnest(restriction_values) v) then
    raise exception 'Invalid selections' using errcode = '22023';
  end if;
  insert into public.profiles (user_id,display_name,date_of_birth,sex,unit_system,height_cm,weight_kg,waist_cm,fitness_level,primary_goal,secondary_goal,training_days_per_week,preferred_session_minutes,training_location,daily_activity,onboarding_completed_at)
  values (uid,trim(payload->>'display_name'),(payload->>'date_of_birth')::date,payload->>'sex',payload->>'unit_system',(payload->>'height_cm')::numeric,(payload->>'weight_kg')::numeric,(payload->>'waist_cm')::numeric,payload->>'fitness_level',payload->>'primary_goal',payload->>'secondary_goal',(payload->>'training_days_per_week')::int,(payload->>'preferred_session_minutes')::int,payload->>'training_location',payload->>'daily_activity',now())
  on conflict (user_id) do update set display_name=excluded.display_name,date_of_birth=excluded.date_of_birth,sex=excluded.sex,unit_system=excluded.unit_system,height_cm=excluded.height_cm,weight_kg=excluded.weight_kg,waist_cm=excluded.waist_cm,fitness_level=excluded.fitness_level,primary_goal=excluded.primary_goal,secondary_goal=excluded.secondary_goal,training_days_per_week=excluded.training_days_per_week,preferred_session_minutes=excluded.preferred_session_minutes,training_location=excluded.training_location,
    daily_activity=case when payload ? 'daily_activity' then excluded.daily_activity else public.profiles.daily_activity end,onboarding_completed_at=coalesce(profiles.onboarding_completed_at,excluded.onboarding_completed_at);
  insert into public.health_profiles(user_id,status,restrictions,notes)
  values(uid,payload->>'health_status',restriction_values,trim(payload->>'health_notes'))
  on conflict(user_id) do update set status=excluded.status,restrictions=excluded.restrictions,notes=excluded.notes;
  delete from public.user_equipment where user_id=uid;
  insert into public.user_equipment(user_id,equipment_type) select uid, unnest(equipment);
end $$;
revoke all on function public.save_foundation_profile(jsonb) from public, anon;
grant execute on function public.save_foundation_profile(jsonb) to authenticated;

-- Accept the new primary goal without changing exact eligibility matching.
create or replace function public.reviewed_context_valid(c jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare k text; a jsonb;
begin
  if c is null or jsonb_typeof(c)<>'object' then return false; end if;
  perform public.workout_payload_keys(c,array['date_of_birth','sex','unit_system','height_cm','weight_kg','waist_cm','fitness_level','primary_goal','secondary_goal','training_days_per_week','preferred_session_minutes','training_location','health_status','health_restrictions','health_notes','equipment']);
  if (select count(*) from jsonb_object_keys(c))<>16 then return false; end if;
  foreach k in array array['date_of_birth','sex','unit_system','fitness_level','primary_goal','training_location','health_status'] loop
    if not public.reviewed_text(c->k) then return false; end if;
  end loop;
  if (c->>'date_of_birth')::date < date '1900-01-01' or c->>'date_of_birth' <> to_char((c->>'date_of_birth')::date,'YYYY-MM-DD') then return false; end if;
  if c->>'sex' not in ('female','male','not_specified') or c->>'unit_system' not in ('metric','imperial') or
     c->>'fitness_level' not in ('beginner','returning','consistent') or
     c->>'primary_goal' not in ('fat_loss','muscle_gain','strength','mobility','general_fitness','body_recomposition') or
     c->>'training_location' not in ('home','gym','both') or
     c->>'health_status' not in ('none_reported','limitations_reported') or c->'health_notes' <> '""'::jsonb then return false; end if;
  if c->'secondary_goal' <> 'null'::jsonb and (jsonb_typeof(c->'secondary_goal')<>'string' or c->>'secondary_goal' not in ('fat_loss','muscle_gain','strength','mobility','general_fitness') or c->>'secondary_goal'=c->>'primary_goal') then return false; end if;
  foreach k in array array['height_cm','weight_kg','training_days_per_week','preferred_session_minutes'] loop
    if jsonb_typeof(c->k) is distinct from 'number' then return false; end if;
  end loop;
  if (c->>'height_cm')::numeric not between 100 and 250 or (c->>'weight_kg')::numeric not between 25 and 350 or
     (c->>'training_days_per_week')::numeric not between 1 and 7 or (c->>'training_days_per_week')::numeric <> trunc((c->>'training_days_per_week')::numeric) or
     (c->>'preferred_session_minutes')::numeric not between 10 and 120 or (c->>'preferred_session_minutes')::numeric <> trunc((c->>'preferred_session_minutes')::numeric) then return false; end if;
  if c->'waist_cm' <> 'null'::jsonb and (jsonb_typeof(c->'waist_cm')<>'number' or (c->>'waist_cm')::numeric not between 30 and 250) then return false; end if;
  foreach k in array array['health_restrictions','equipment'] loop
    a:=c->k;
    if jsonb_typeof(a) is distinct from 'array' then return false; end if;
    if exists(select 1 from jsonb_array_elements(a) x where jsonb_typeof(x)<>'string') then return false; end if;
    if (select count(*)<>count(distinct x) from jsonb_array_elements(a) x) then return false; end if;
    if a <> coalesce((select jsonb_agg(x order by x) from jsonb_array_elements(a) x),'[]'::jsonb) then return false; end if;
  end loop;
  if jsonb_array_length(c->'equipment')=0 or exists(select 1 from jsonb_array_elements_text(c->'equipment') x where x not in ('bodyweight','chair','wall','mat','dumbbells','barbell','bench','resistance_bands','cable_machine','machines','kettlebell','treadmill','bike','pool','step','rail','box','sled')) then return false; end if;
  if exists(select 1 from jsonb_array_elements_text(c->'health_restrictions') x where x not in ('knee_pain','shoulder_pain','back_pain','balance_risk','wrist_pain','hip_pain','achilles_pain','grip_injury','abdominal_strain','pain_lying_flat')) then return false; end if;
  if (c->>'health_status'='none_reported') <> (jsonb_array_length(c->'health_restrictions')=0) then return false; end if;
  return true;
exception when others then return false;
end $$;

-- Aggregate in one statement to avoid paging limits. Missing values remain unknown.
create function public.nutrition_week(start_day date, zone_name text)
returns table (day date, meals bigint, water bigint, kcal bigint, protein bigint, carbs bigint, fat bigint)
language sql stable security invoker set search_path='' as $$
 select e.logged_on, count(*) filter(where e.kind='meal'), coalesce(sum(e.water_ml),0),
   case when count(e.kcal)=count(*) filter(where e.kind='meal') then coalesce(sum(e.kcal),0) end,
   coalesce(sum(e.protein_tenths),0),
   case when count(e.carb_tenths)=count(*) filter(where e.kind='meal') then coalesce(sum(e.carb_tenths),0) end,
   case when count(e.fat_tenths)=count(*) filter(where e.kind='meal') then coalesce(sum(e.fat_tenths),0) end
 from public.nutrition_entries e
 where e.user_id=(select auth.uid()) and e.timezone=zone_name and e.logged_on between start_day and start_day+6
 group by e.logged_on order by e.logged_on;
$$;
revoke all on function public.nutrition_week(date,text) from public,anon;
grant execute on function public.nutrition_week(date,text) to authenticated;
