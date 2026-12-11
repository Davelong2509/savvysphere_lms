begin;

create function pg_temp.fixture(n integer) returns uuid language sql immutable
as $$ select ('00000000-0000-4600-8000-' || lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.actor(n integer) returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture(n),'role','authenticated',
    'session_id',pg_temp.fixture(100+n),'aal',case when n in (1,2) then 'aal2' else 'aal1' end)::text,true)
$$;
create function pg_temp.assert(condition boolean,label text) returns void language plpgsql as $$
begin
  if condition is distinct from true then raise exception 'Failed assertion: %',label; end if;
end;
$$;
create function pg_temp.denied(statement text, expected text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlstate=expected then return; end if;
    raise exception 'Expected %, got %: %',expected,sqlstate,sqlerrm;
  end;
  raise exception 'Statement unexpectedly succeeded';
end;
$$;
insert into auth.sessions(id,user_id) select pg_temp.fixture(100+n),pg_temp.fixture(n) from generate_series(1,7) n;

select '1..3';
set local role authenticated;
do $$
declare request uuid;
begin
  perform pg_temp.actor(4);
  request:=public.lms_manage_privacy_request('request','access');
  perform pg_temp.assert(public.lms_manage_privacy_request('request','access')=request,'a second open request is idempotent');
  perform pg_temp.assert((select requester_id=pg_temp.fixture(4) from public.privacy_requests where id=request),'owner sees own request');
  perform pg_temp.denied($q$select public.lms_consume_auth_rate('sign_in',repeat('a',64))$q$,'42501');
  perform pg_temp.actor(5);
  perform pg_temp.assert((select count(*)=0 from public.privacy_requests where id=request),'another learner cannot see the request');
  perform pg_temp.denied(format('select public.lms_manage_privacy_request(%L,null,%L)','withdraw',request),'42501');
  perform pg_temp.actor(2);
  perform pg_temp.denied(format('select public.lms_manage_privacy_request(%L,null,%L)','resolved',request),'42501');
  perform pg_temp.actor(1);
  perform public.lms_manage_privacy_request('reviewing',null,request);
  perform public.lms_manage_privacy_request('resolved',null,request);
  perform pg_temp.assert((select status='resolved' and handled_by=pg_temp.fixture(1) from public.privacy_requests where id=request),'privacy administrator resolves');
  perform pg_temp.assert((select count(*)=3 from public.audit_logs where entity_id=request),'all state changes audited, duplicates ignored');
end;
$$;
select 'ok 1 - privacy ownership, deduplication, role restriction and audit history';
reset role;
set local role service_role;
do $$
begin
  for n in 1..3 loop
    perform pg_temp.assert(public.lms_consume_auth_rate('recover',repeat('b',64)),'within rate window');
  end loop;
  perform pg_temp.assert(not public.lms_consume_auth_rate('recover',repeat('b',64)),'next request rejected');
  perform pg_temp.assert(public.lms_consume_auth_rate('recover',repeat('c',64)),'separate key unaffected');
  perform pg_temp.assert(public.lms_consume_auth_rate('sign_in',repeat('b',64)),'separate action unaffected');
end;
$$;
select 'ok 2 - service-only rate windows and independent quotas';
reset role;
insert into lms_private.auth_rate_windows values('sign_in',repeat('a',64),now()-interval '2 days',1);
set local role service_role;
select public.lms_prune_auth_rate();
reset role;
select pg_temp.assert(not exists(select 1 from lms_private.auth_rate_windows where digest=repeat('a',64)),'stale rate windows removed');
select 'ok 3 - rate key retention';
rollback;
