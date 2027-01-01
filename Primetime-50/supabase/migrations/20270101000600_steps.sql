-- One total per member and local calendar day. Keep overrides independent of syncs.
create table public.step_days (
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null check(day between date '1900-01-01' and date '2100-12-31'),
 manual integer check(manual between 0 and 250000),
 tracked integer check(tracked between 0 and 250000),
 source text check(source in ('Apple Health','Tracker','CSV')),
 received_at timestamptz,
 primary key(user_id,day)
);
create table public.step_goals (
 user_id uuid primary key references auth.users(id) on delete cascade,
 goal integer not null check(goal between 1 and 250000)
);
create table public.step_links (
 user_id uuid primary key references auth.users(id) on delete cascade,
 fingerprint bytea not null unique,
 provider text not null check(provider in ('Apple Health','Tracker')),
 zone text not null,
 expires_at timestamptz not null,
 last_sync timestamptz
);
alter table public.step_days enable row level security;
alter table public.step_goals enable row level security;
alter table public.step_links enable row level security;
revoke all on public.step_days,public.step_goals,public.step_links from public,anon,authenticated;
grant select,insert,update,delete on public.step_days,public.step_goals to authenticated;
grant select(user_id,provider,zone,expires_at,last_sync),delete on public.step_links to authenticated;
create policy steps_owner on public.step_days for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy goals_owner on public.step_goals for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy link_read on public.step_links for select to authenticated using(user_id=(select auth.uid()));
create policy link_remove on public.step_links for delete to authenticated using(user_id=(select auth.uid()));
insert into public.step_days(user_id,day,manual) select user_id,measured_on,step_count from public.body_metrics
 where step_count between 0 and 250000 and measured_on between date '1900-01-01' and date '2100-12-31';

-- Client generates 32 random bytes. Only its digest is stored. Never return a secret on reads.
create function public.link_step_device(provider_name text,zone_name text,key_hash text) returns void
language plpgsql security definer set search_path='' as $$
declare owner_id uuid:=auth.uid();
begin
 if owner_id is null or key_hash is null or key_hash !~ '^[0-9a-f]{64}$' or
 not exists(select 1 from pg_catalog.pg_timezone_names where name=zone_name)
 then raise exception using errcode='22023',message='Invalid connection'; end if;
 insert into public.step_links(user_id,provider,zone,fingerprint,expires_at)
 values(owner_id,provider_name,zone_name,decode(key_hash,'hex'),now()+interval '90 days')
 on conflict (user_id) do update set provider=excluded.provider,zone=excluded.zone,fingerprint=excluded.fingerprint,expires_at=excluded.expires_at,last_sync=null;
end $$;
revoke all on function public.link_step_device(text,text,text) from public,anon,authenticated;
grant execute on function public.link_step_device(text,text,text) to authenticated;

-- Narrow write-only receiver for a Shortcuts HTTP POST. The sender cannot supply a user ID.
create function public.push_step_total(steps integer,day date default null) returns void
language plpgsql security definer set search_path='' as $$
declare token text:=current_setting('request.headers',true)::jsonb->>'x-step-key';
 link public.step_links; today date; requested_day date;
begin
 if token is null or token !~ '^[0-9a-f]{64}$' then raise exception using errcode='42501',message='Invalid step connection'; end if;
 select * into link from public.step_links where fingerprint=sha256(convert_to(token,'UTF8')) and expires_at>now() for update;
 if not found then raise exception using errcode='42501',message='Invalid step connection'; end if;
 today:=(now() at time zone link.zone)::date;
 requested_day:=coalesce($2,today);
 if steps is null or steps not between 0 and 250000 or requested_day not between today-1 and today then
 raise exception using errcode='22023',message='Invalid daily total'; end if;
 insert into public.step_days(user_id,day,tracked,source,received_at) values(link.user_id,requested_day,steps,link.provider,now())
 on conflict on constraint step_days_pkey do update set tracked=excluded.tracked,source=excluded.source,received_at=excluded.received_at;
 update public.step_links set last_sync=now() where user_id=link.user_id;
end $$;
revoke all on function public.push_step_total(integer,date) from public,anon,authenticated;
grant execute on function public.push_step_total(integer,date) to anon;
notify pgrst,'reload schema';
