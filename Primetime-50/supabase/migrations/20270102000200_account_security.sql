-- Reserve a slot before trying the password to handle concurrent requests.
create table pf_security.login_limits (
  subject bytea primary key,
  attempts integer not null check (attempts between 1 and 5),
  expires_at timestamptz not null
);
create index login_expiry on pf_security.login_limits(expires_at);
alter table pf_security.login_limits enable row level security;
revoke all on pf_security.login_limits from public,anon,authenticated;

create function public.pf_login_attempt(subject_hash text, succeeded boolean default false)
returns boolean language plpgsql security definer set search_path='' as $$
declare k bytea;
begin
  if subject_hash is null or subject_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid identifier'; end if;
  k:=decode(subject_hash,'hex');
  delete from pf_security.login_limits where expires_at<=now();
  if succeeded then
    delete from pf_security.login_limits where subject=k;
    return true;
  end if;
  insert into pf_security.login_limits as l(subject,attempts,expires_at)
    values(k,1,now()+interval '15 minutes')
    on conflict(subject) do update set attempts=l.attempts+1,expires_at=now()+interval '15 minutes'
    where l.attempts<5;
  return found;
end $$;
revoke all on function public.pf_login_attempt(text,boolean) from public,authenticated,anon;
grant execute on function public.pf_login_attempt(text,boolean) to service_role;
create or replace function public.pf_session(action text default 'check') returns jsonb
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
  -- Verify the factor against live enrollment. A valid first-factor token
  -- alone may not read data or extend its deadline after enrollment.
  if action <> 'logout' and coalesce(auth.jwt()->>'aal','aal1') <> 'aal2'
    and exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified')
  then raise sqlstate 'PT403' using message='Authenticator verification required'; end if;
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

notify pgrst,'reload schema';
