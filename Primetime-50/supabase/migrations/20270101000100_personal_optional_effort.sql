-- Personal sessions require only reps and load. Reviewed records retain their original completion checks.
create or replace function public.complete_workout_record(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); rid uuid; expected integer; result public.workout_logs;
begin
  if uid is null then raise exception using errcode = '42501', message = 'Authentication required'; end if;
  perform public.workout_payload_keys(payload, array['id','expected_revision']);
  if jsonb_typeof(payload->'id') is distinct from 'string' or jsonb_typeof(payload->'expected_revision') is distinct from 'number' or
     (payload->>'expected_revision')::numeric not between 0 and 2147483646 or
     (payload->>'expected_revision')::numeric <> trunc((payload->>'expected_revision')::numeric) then
    raise exception using errcode = '22023', message = 'Invalid identity/revision';
  end if;
  rid := (payload->>'id')::uuid; expected := (payload->>'expected_revision')::integer;
  select * into result from public.workout_logs where id = rid and user_id = uid and record_mode in ('personal','reviewed') for update;
  if not found then raise exception using errcode = 'P0002', message = 'Workout not found'; end if;
  -- A replay returns the original row without touching timestamps or revision.
  if result.completed then return to_jsonb(result); end if;
  if result.revision <> expected then raise exception using errcode = '40001', message = 'Workout changed'; end if;
  if not exists (select 1 from public.exercise_set_logs where workout_log_id = rid and user_id = uid) or
     exists (select 1 from public.exercise_set_logs where workout_log_id = rid and user_id = uid and
       (exercise_key is null or reps is null or weight is null or (result.record_mode = 'reviewed' and rpe is null))) then
    raise exception using errcode = '55000', message = 'Save complete set values first';
  end if;
  if result.record_mode='reviewed' and (
    (select count(*) from public.exercise_set_logs where workout_log_id=rid and user_id=uid) <>
    (select sum((e->>'sets')::integer) from jsonb_array_elements(result.prescription_snapshot->'prescription'->'exercises') e)
  ) then raise exception using errcode='55000',message='Original prescribed sets are incomplete'; end if;
  update public.workout_logs set completed = true, completed_at = clock_timestamp(), revision = revision + 1 where id = rid returning * into result;
  return to_jsonb(result);
end $$;
revoke all on function public.complete_workout_record(jsonb) from public, anon;
grant execute on function public.complete_workout_record(jsonb) to authenticated;
