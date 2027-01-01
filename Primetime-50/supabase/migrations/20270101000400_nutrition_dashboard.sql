-- Add optional meal details. Keep historical unknowns null and legacy writes valid.
alter table public.nutrition_entries
 add column meal_slot text check(meal_slot in ('Breakfast','Lunch','Dinner','Snack')),
 add column kcal integer check(kcal between 0 and 100000),
 add column carb_tenths integer check(carb_tenths between 0 and 100000),
 add column fat_tenths integer check(fat_tenths between 0 and 100000),
 add constraint meal_only check(kind='meal' or num_nonnulls(meal_slot,kcal,carb_tenths,fat_tenths)=0);

-- One goal card and individually removable saved meals per member.
create table public.nutrition_cards (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 slot text not null check(slot='goals' or slot ~ '^[0-9a-f-]{36}$'),
 details jsonb not null check(jsonb_typeof(details)='object' and octet_length(details::text)<=14000),
 primary key(user_id,slot)
);
alter table public.nutrition_cards enable row level security;
revoke all on public.nutrition_cards from public,anon,authenticated;
grant select,insert,update,delete on public.nutrition_cards to authenticated;
create policy own_cards on public.nutrition_cards for all to authenticated
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create or replace function public.read_nutrition_day(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); result jsonb;
begin
 if uid is null then raise exception using errcode='42501',message='Authentication required'; end if;
 perform public.nutrition_validate_day(payload);
 -- One statement snapshot, no PostgREST row-limit truncation of the day's entries/totals.
 select jsonb_build_object('day',payload->>'day','timezone',payload->>'timezone',
  'entries',coalesce(jsonb_agg(jsonb_build_object('id',e.id,'kind',e.kind,'logged_on',e.logged_on,'timezone',e.timezone,
   'description',e.description,'protein_tenths',e.protein_tenths,'water_ml',e.water_ml,'revision',e.revision) || jsonb_strip_nulls(jsonb_build_object('meal_slot',e.meal_slot,'kcal',e.kcal,'carb_tenths',e.carb_tenths,'fat_tenths',e.fat_tenths)) order by e.created_at,e.id),'[]'::jsonb),
  'totals',jsonb_build_object('protein_tenths',coalesce(sum(e.protein_tenths),0),'water_ml',coalesce(sum(e.water_ml),0))) into result
 from public.nutrition_entries e where e.user_id=uid and e.logged_on=(payload->>'day')::date and e.timezone=payload->>'timezone';
 return result;
end $$;
revoke all on function public.read_nutrition_day(jsonb) from public,anon,authenticated;
grant execute on function public.read_nutrition_day(jsonb) to authenticated;

create or replace function public.mutate_nutrition_record(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); mid uuid; rid uuid; operation text; e jsonb; expected integer;
 prior public.nutrition_mutation_receipts; saved public.nutrition_entries; result jsonb;
begin
 if uid is null then raise exception using errcode='42501',message='Authentication required'; end if;
 if payload is null or jsonb_typeof(payload) is distinct from 'object' or
    jsonb_typeof(payload->'mutation_id') is distinct from 'string' or
    jsonb_typeof(payload->'action') is distinct from 'string' then
  raise exception using errcode='22023',message='Invalid mutation';
 end if;
 mid:=(payload->>'mutation_id')::uuid; operation:=payload->>'action';
 if operation not in ('create','update','delete') then raise exception using errcode='22023',message='Invalid action'; end if;
 -- Serialize this owner's mutations, including same-key retries and concurrent revisions.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,11011));
 select * into prior from public.nutrition_mutation_receipts where user_id=uid and mutation_id=mid;
 if found then
  if prior.request<>payload then raise exception using errcode='P1101',message='Mutation identity conflict'; end if;
  return prior.result; -- Never replay side effects, even after later edits or deletion.
 end if;
 if operation='delete' then
  if (select count(*) from jsonb_object_keys(payload))<>4 or
     exists(select 1 from jsonb_object_keys(payload) k where k not in ('action','mutation_id','id','expected_revision')) or
     jsonb_typeof(payload->'id') is distinct from 'string' or
     jsonb_typeof(payload->'expected_revision') is distinct from 'number' or
     (payload->>'expected_revision')::numeric<>trunc((payload->>'expected_revision')::numeric) then
   raise exception using errcode='22023',message='Invalid deletion';
  end if;
  rid:=(payload->>'id')::uuid; expected:=(payload->>'expected_revision')::integer;
 else
  if (select count(*) from jsonb_object_keys(payload))<>3 or
     exists(select 1 from jsonb_object_keys(payload) k where k not in ('action','mutation_id','entry')) or
     jsonb_typeof(payload->'entry') is distinct from 'object' then raise exception using errcode='22023',message='Invalid entry'; end if;
  e:=payload->'entry';
  if (select count(*) from jsonb_object_keys(e - array['meal_slot','kcal','carb_tenths','fat_tenths']))<>8 or
     exists(select 1 from jsonb_object_keys(e) k where k not in ('id','kind','logged_on','timezone','description','protein_tenths','water_ml','revision','meal_slot','kcal','carb_tenths','fat_tenths')) or
     jsonb_typeof(e->'id') is distinct from 'string' or jsonb_typeof(e->'kind') is distinct from 'string' or
     jsonb_typeof(e->'revision') is distinct from 'number' or (e->>'revision')::numeric<>trunc((e->>'revision')::numeric) then
   raise exception using errcode='22023',message='Invalid entry fields';
  end if;
  perform public.nutrition_validate_day(jsonb_build_object('day',e->'logged_on','timezone',e->'timezone'));
  if (e->>'kind'='water' and e ?| array['meal_slot','kcal','carb_tenths','fat_tenths'])
    or (e ? 'meal_slot' and jsonb_typeof(e->'meal_slot') <> 'string')
    or exists(select 1 from jsonb_each(e) where key in ('kcal','carb_tenths','fat_tenths')
      and (jsonb_typeof(value)<>'number' or value::text !~ '^[0-9]{1,6}$')) then
   raise exception using errcode='22023',message='Invalid meal details';
  end if;
  if e->>'kind'='meal' then
   if jsonb_typeof(e->'description') is distinct from 'string' or jsonb_typeof(e->'protein_tenths') is distinct from 'number' or
      (e->>'protein_tenths')::numeric<>trunc((e->>'protein_tenths')::numeric) or e->'water_ml'<>'null'::jsonb or
      e->>'description'<>btrim(e->>'description') then raise exception using errcode='22023',message='Invalid meal'; end if;
  elsif e->>'kind'='water' then
   if e->'description'<>'null'::jsonb or e->'protein_tenths'<>'null'::jsonb or
      jsonb_typeof(e->'water_ml') is distinct from 'number' or (e->>'water_ml')::numeric<>trunc((e->>'water_ml')::numeric) then
    raise exception using errcode='22023',message='Invalid water'; end if;
  else raise exception using errcode='22023',message='Invalid entry kind'; end if;
  rid:=(e->>'id')::uuid; expected:=(e->>'revision')::integer;
 end if;
 if expected not between 0 and 2147483646 then raise exception using errcode='22023',message='Invalid revision'; end if;
 if operation='create' then
  if expected<>0 then raise exception using errcode='22023',message='Invalid initial revision'; end if;
  insert into public.nutrition_entries(id,user_id,kind,logged_on,timezone,description,protein_tenths,water_ml,meal_slot,kcal,carb_tenths,fat_tenths)
   values(rid,uid,e->>'kind',(e->>'logged_on')::date,e->>'timezone',e->>'description',(e->>'protein_tenths')::integer,(e->>'water_ml')::integer,e->>'meal_slot',(e->>'kcal')::integer,(e->>'carb_tenths')::integer,(e->>'fat_tenths')::integer)
   on conflict(id) do nothing returning * into saved;
  if not found then raise exception using errcode='P1101',message='Entry identity conflict'; end if;
 else
  select * into saved from public.nutrition_entries where id=rid and user_id=uid for update;
  if not found then raise exception using errcode='P0002',message='Owned entry not found'; end if;
  if saved.revision<>expected or expected=2147483646 then raise exception using errcode='P1101',message='Entry revision conflict'; end if;
  if operation='delete' then
   delete from public.nutrition_entries where id=rid and user_id=uid;
  else
   if saved.kind<>e->>'kind' then raise exception using errcode='22023',message='Entry kind is immutable'; end if;
   update public.nutrition_entries set logged_on=(e->>'logged_on')::date,timezone=e->>'timezone',description=e->>'description',
    protein_tenths=(e->>'protein_tenths')::integer,water_ml=(e->>'water_ml')::integer,meal_slot=e->>'meal_slot', kcal=(e->>'kcal')::integer, carb_tenths=(e->>'carb_tenths')::integer, fat_tenths=(e->>'fat_tenths')::integer,
    revision=revision+1,updated_at=now()
    where id=rid and user_id=uid returning * into saved;
  end if;
 end if;
 result:=jsonb_build_object('mutation_id',mid,'id',rid,'action',operation,'revision',saved.revision);
 insert into public.nutrition_mutation_receipts(user_id,mutation_id,request,result) values(uid,mid,payload,result);
 return result;
end $$;
revoke all on function public.mutate_nutrition_record(jsonb) from public,anon,authenticated;
grant execute on function public.mutate_nutrition_record(jsonb) to authenticated;
