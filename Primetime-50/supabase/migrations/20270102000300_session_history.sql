-- Session handles returned by the API are independent of the Auth session IDs.
create table pf_security.device_log (
  sid uuid primary key,
  handle uuid not null unique default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  device text not null default 'Unknown browser',
  started timestamptz not null,
  reviewed timestamptz not null,
  ended timestamptz,
  reason text check(reason in ('Signed out','Remote sign-out','Session expired','Session ended'))
);
create index device_history_owner on pf_security.device_log(owner_id,started desc);
create index device_history_expiry on pf_security.device_log(started);
alter table pf_security.device_log enable row level security;
revoke all on pf_security.device_log from public,anon,authenticated;

create function public.pf_devices(intent text default 'poll', target uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  here uuid:=(auth.jwt()->>'session_id')::uuid;
  agent text:=coalesce(current_setting('request.headers',true)::jsonb->>'user-agent','');
  browser_name text;
  platform_name text;
  label text;
  moment timestamptz:=statement_timestamp();
  reviewed_at timestamptz;
  other record;
  revoked_count integer:=0;
  notice jsonb;
  sessions jsonb;
  history jsonb;
begin
  perform public.pf_session('check');
  if me is null or here is null or intent is null or intent not in ('poll','list','dismiss','revoke','others','leave') then
    raise exception using errcode='22023',message='Invalid device request';
  end if;
  browser_name:=case when agent ~* 'Edg[/Ai]' then 'Edge'
    when agent ~* 'Firefox|FxiOS' then 'Firefox'
    when agent ~* 'Chrome|CriOS' then 'Chrome'
    when agent ~* 'Safari' then 'Safari' else 'Unknown browser' end;
  platform_name:=case when agent ~* 'iPhone|iPod' then 'iPhone'
    when agent ~* 'iPad' then 'iPad' when agent ~* 'Android' then 'Android'
    when agent ~* 'Windows' then 'Windows' when agent ~* 'Macintosh' then 'Mac'
    when agent ~* 'Linux' then 'Linux' else '' end;
  label:=browser_name || case when platform_name='' then '' else ' on '||platform_name end;
  -- Serialize changes for this account. A poll never refreshes the inactivity deadline.
  perform pg_advisory_xact_lock(hashtextextended(me::text, 83));
  delete from pf_security.device_log where started < moment-interval '30 days';
  insert into pf_security.device_log(sid,owner_id,started,reviewed)
    select s.id,me,s.created_at,s.created_at from auth.sessions s
    where s.user_id=me and s.created_at>moment-interval '12 hours'
    and (s.id=here or s.aal::text='aal2' or not exists(
      select 1 from auth.mfa_factors f where f.user_id=me and f.status='verified'))
    order by s.created_at
    on conflict (sid) do nothing;
  update pf_security.device_log set device=label
    where sid=here and owner_id=me and device='Unknown browser' and label<>'Unknown browser';
  -- Expiry is derived from the very same last interaction as pf_session.
  with expiry as (
    select d.sid, a.revoked, s.id is null as gone,
      least(d.started+interval '12 hours',coalesce(a.touched,d.started)+
        case when a.workout then interval '30 minutes' else interval '15 minutes' end) as deadline
    from pf_security.device_log d left join pf_security.activity a on a.sid=d.sid
    left join auth.sessions s on s.id=d.sid and s.user_id=me
    where d.owner_id=me and d.ended is null and d.sid<>here
  )
  update pf_security.device_log d set ended=least(moment,x.deadline),
    reason=case when x.revoked then 'Signed out' when x.deadline<=moment then 'Session expired' else 'Session ended' end
  from expiry x where d.sid=x.sid and (x.revoked or x.gone or x.deadline<=moment);

  if intent='leave' then
    update pf_security.device_log set ended=moment,reason='Signed out' where sid=here and owner_id=me;
    perform public.pf_session('logout');
    return '{}'::jsonb;
  end if;
  if intent in ('revoke','others') then
    for other in select d.sid from pf_security.device_log d
      where d.owner_id=me and d.sid<>here and d.ended is null and (intent='others' or d.handle=target)
    loop
      insert into pf_security.activity(sid,touched,revoked) values(other.sid,moment,true)
        on conflict(sid) do update set revoked=true;
      update pf_security.device_log set ended=moment,reason='Remote sign-out'
        where sid=other.sid and owner_id=me;
      revoked_count:=revoked_count+1;
    end loop;
    if intent='revoke' and revoked_count=0 then raise sqlstate 'PT404' using message='Session unavailable'; end if;
  end if;
  if intent='dismiss' then
    update pf_security.device_log set reviewed=greatest(reviewed,
      coalesce((select t.started from pf_security.device_log t where t.handle=target and t.owner_id=me and t.sid<>here),reviewed))
      where owner_id=me and sid=here;
  end if;
  select d.reviewed into reviewed_at from pf_security.device_log d where d.sid=here and d.owner_id=me;
  select jsonb_build_object('id',d.handle,'device',d.device,'at',d.started) into notice
    from pf_security.device_log d where d.owner_id=me and d.started>reviewed_at and d.sid<>here
    order by d.started desc limit 1;
  if intent in ('poll','dismiss') then return jsonb_build_object('notice',notice); end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',d.handle,'device',d.device,'current',d.sid=here,
    'started',d.started,'last',coalesce(a.touched,d.started)) order by (d.sid=here) desc,d.started desc),'[]')
    into sessions from pf_security.device_log d left join pf_security.activity a on d.sid=a.sid
    where d.owner_id=me and d.ended is null;
  select coalesce(jsonb_agg(jsonb_build_object('event',event,'device',device,'at',at_time) order by at_time desc),'[]')
    into history from (
      select d.device,'Signed in' as event,d.started as at_time from pf_security.device_log d where d.owner_id=me
      union all
      select d.device,d.reason,d.ended from pf_security.device_log d where d.owner_id=me and d.ended is not null
      order by at_time desc limit 100
    ) events;
  return jsonb_build_object('notice',notice,'sessions',sessions,'history',history,'count',revoked_count);
end $$;
revoke all on function public.pf_devices(text,uuid) from public,anon;
grant execute on function public.pf_devices(text,uuid) to authenticated;
notify pgrst,'reload schema';
