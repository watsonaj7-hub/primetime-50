-- UAT and production must be migrated separately. Do not displace another Data API hook.
do $$
begin
  if exists (
    select 1 from pg_catalog.pg_db_role_setting s
    cross join lateral unnest(s.setconfig) as c
    where s.setrole in (0,'authenticator'::regrole)
      and s.setdatabase in (0,(select oid from pg_database where datname=current_database()))
      and c like 'pgrst.db_pre_request=%' and c <> 'pgrst.db_pre_request='
  ) then raise exception 'Existing PostgREST hook requires review'; end if;
end $$;

create schema pf_security;
revoke all on schema pf_security from public, anon, authenticated;
create table pf_security.activity (
  sid uuid primary key,
  touched timestamptz not null,
  workout boolean not null default false,
  revoked boolean not null default false
);
alter table pf_security.activity enable row level security;
revoke all on pf_security.activity from public,anon,authenticated;
create index activity_age on pf_security.activity(touched);

-- A refresh keeps the original session_id. Only the server supplies timestamps.
create function public.pf_session(action text default 'check') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  sid_claim uuid := (auth.jwt()->>'session_id')::uuid;
  born timestamptz;
  current_time_utc timestamptz;
  row_state pf_security.activity;
  deadline timestamptz;
  hard_limit timestamptz;
begin
  if action is null or action not in ('check','activity','workout','logout') then
    raise exception using errcode='22023', message='Invalid session action';
  end if;
  select created_at into born from auth.sessions where id=sid_claim and user_id=auth.uid();
  if born is null then raise sqlstate 'PT401' using message='Sign in again'; end if;
  hard_limit := born + interval '12 hours';
  if action <> 'check' then
    insert into pf_security.activity(sid,touched) values(sid_claim,born) on conflict do nothing;
    select * into row_state from pf_security.activity where sid=sid_claim for update;
  else
    select * into row_state from pf_security.activity where sid=sid_claim;
  end if;
  current_time_utc := clock_timestamp();
  deadline := least(hard_limit, coalesce(row_state.touched,born) +
    case when row_state.workout then interval '30 minutes' else interval '15 minutes' end);
  if row_state.revoked or deadline <= current_time_utc then
    raise sqlstate 'PT401' using message='Sign in again';
  end if;
  if action = 'logout' then
    update pf_security.activity set revoked=true where sid=sid_claim;
    return null;
  elsif action <> 'check' then
    update pf_security.activity set touched=current_time_utc,workout=(action='workout') where sid=sid_claim;
    deadline := least(hard_limit,current_time_utc +
      case when action='workout' then interval '30 minutes' else interval '15 minutes' end);
    -- After twelve hours the original auth session cannot be renewed even without this row.
    delete from pf_security.activity where touched < current_time_utc - interval '13 hours';
  end if;
  return jsonb_build_object('remaining',floor(1000*extract(epoch from deadline-current_time_utc)),
    'absolute',floor(1000*extract(epoch from hard_limit-current_time_utc)));
end $$;
revoke all on function public.pf_session(text) from public,anon;
grant execute on function public.pf_session(text) to authenticated;

create function public.pf_check_request() returns void language plpgsql security invoker
set search_path='' as $$
begin
  if current_user='authenticated' then perform public.pf_session('check'); end if;
end $$;
grant execute on function public.pf_check_request() to anon,authenticated,service_role;
alter role authenticator set pgrst.db_pre_request='public.pf_check_request';
notify pgrst,'reload schema';
notify pgrst,'reload config';
