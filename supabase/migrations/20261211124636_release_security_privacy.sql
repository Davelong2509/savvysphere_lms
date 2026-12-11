begin;

create table lms_private.auth_rate_windows (
  action text not null check(action in ('sign_in','recover','checkout')),
  digest text not null check(digest ~ '^[a-f0-9]{64}$'),
  window_start timestamptz not null,
  hits smallint not null check(hits between 1 and 1000),
  primary key(action,digest,window_start)
);
create index auth_rate_window_cleanup on lms_private.auth_rate_windows(window_start);

create function lms_private.consume_auth_rate(kind text, subject text) returns boolean
language plpgsql security definer set search_path='' as $$
declare window_size interval; ceiling smallint; used smallint;
begin
  case kind
    when 'sign_in' then window_size:=interval '10 minutes'; ceiling:=12;
    when 'recover' then window_size:=interval '30 minutes'; ceiling:=3;
    when 'checkout' then window_size:=interval '15 minutes'; ceiling:=15;
    else raise invalid_parameter_value;
  end case;
  if subject is null or subject !~ '^[a-f0-9]{64}$' then raise invalid_parameter_value; end if;
  insert into lms_private.auth_rate_windows(action,digest,window_start,hits)
    values(kind,subject,date_bin(window_size,clock_timestamp(),'2020-01-01T00:00:00Z'::timestamptz),1)
    on conflict(action,digest,window_start) do update set hits=auth_rate_windows.hits+1
    where auth_rate_windows.hits<ceiling returning hits into used;
  return used is not null;
end;
$$;
create function public.lms_consume_auth_rate(kind text,subject text) returns boolean
language sql set search_path='' as $$ select lms_private.consume_auth_rate($1,$2) $$;

create function lms_private.prune_auth_rate() returns void
language sql security definer set search_path='' as $$
  delete from lms_private.auth_rate_windows where window_start<now()-interval '24 hours'
$$;
create function public.lms_prune_auth_rate() returns void
language sql set search_path='' as $$ select lms_private.prune_auth_rate() $$;
revoke all on function lms_private.consume_auth_rate(text,text),public.lms_consume_auth_rate(text,text),
  lms_private.prune_auth_rate(),public.lms_prune_auth_rate() from public,anon,authenticated;
grant execute on function lms_private.consume_auth_rate(text,text),public.lms_consume_auth_rate(text,text),
  lms_private.prune_auth_rate(),public.lms_prune_auth_rate() to service_role;

insert into public.permissions(code,description) values('privacy.manage','Handle Academy privacy requests');
insert into public.role_permissions(role_code,permission_code) values('super_admin','privacy.manage');

create table public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check(kind in ('access','erasure')),
  status text not null default 'submitted' check(status in ('submitted','reviewing','resolved','declined','withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  handled_by uuid references public.profiles(id) on delete set null
);
create unique index privacy_one_open_request on public.privacy_requests(requester_id,kind) where status in ('submitted','reviewing');
create index privacy_queue on public.privacy_requests(status,created_at);
alter table public.privacy_requests enable row level security;
revoke all on public.privacy_requests from anon,authenticated;
grant select on public.privacy_requests to authenticated;
create policy privacy_request_read on public.privacy_requests for select to authenticated using (
  lms_private.session_allowed() and (requester_id=auth.uid() or lms_private.has_permission('privacy.manage'))
);

create function lms_private.manage_privacy_request(operation text,request_kind text,target uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); r public.privacy_requests%rowtype; result uuid; next_state text;
begin
  if not lms_private.session_allowed() then raise insufficient_privilege; end if;
  if operation='request' then
    if request_kind is null or request_kind not in ('access','erasure') or target is not null then raise invalid_parameter_value; end if;
    insert into public.privacy_requests(requester_id,kind) values(actor,request_kind)
      on conflict(requester_id,kind) where status in ('submitted','reviewing') do nothing returning id into result;
    if result is null then select id into result from public.privacy_requests
      where requester_id=actor and kind=request_kind and status in ('submitted','reviewing'); return result; end if;
  else
    select * into strict r from public.privacy_requests where id=target for update;
    if operation='withdraw' then
      if r.requester_id<>actor then raise insufficient_privilege; end if;
      next_state:='withdrawn';
    elsif operation in ('reviewing','resolved','declined') and lms_private.has_permission('privacy.manage') then
      if r.requester_id=actor then raise insufficient_privilege; end if;
      next_state:=operation;
    else raise insufficient_privilege;
    end if;
    if r.status not in ('submitted','reviewing') then raise check_violation; end if;
    update public.privacy_requests set status=next_state,updated_at=now(),
      handled_by=case when operation='withdraw' then handled_by else actor end where id=target returning id into result;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
    values(actor,'privacy.'||operation,'privacy_request',result);
  return result;
end;
$$;
create function public.lms_manage_privacy_request(operation text,request_kind text default null,target uuid default null)
returns uuid language sql set search_path='' as $$ select lms_private.manage_privacy_request($1,$2,$3) $$;
revoke all on function lms_private.manage_privacy_request(text,text,uuid),public.lms_manage_privacy_request(text,text,uuid)
  from public,anon,authenticated;
grant execute on function lms_private.manage_privacy_request(text,text,uuid),public.lms_manage_privacy_request(text,text,uuid)
  to authenticated;

create function public.lms_stage_schema() returns text
language sql set search_path='' as $$ select 'phase-11'::text $$;
revoke all on function public.lms_stage_schema() from public,anon;
grant execute on function public.lms_stage_schema() to service_role;
commit;
