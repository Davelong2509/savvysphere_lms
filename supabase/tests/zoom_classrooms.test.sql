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
reset role;
insert into public.cohort_schedule_items(id,cohort_id,title,starts_at,ends_at,status,join_url)
values(pg_temp.fixture(960),pg_temp.fixture(51),'Live workshop',now()+interval '5 minutes',now()+interval '1 hour',
  'published','https://zoom.us/j/123456789?pwd=example');
set local role authenticated;
do $$
begin
  perform pg_temp.actor(4);
  perform pg_temp.assert(public.lms_zoom_join(pg_temp.fixture(960))='https://zoom.us/j/123456789?pwd=example','authorised learner can join in window');
  perform pg_temp.denied($q$select join_url from public.cohort_schedule_items$q$,'42501');
  perform pg_temp.denied($q$select public.lms_zoom_claim()$q$,'42501');
  perform pg_temp.actor(5);
  perform pg_temp.assert(public.lms_zoom_join(pg_temp.fixture(960)) is null,'another cohort cannot join');
  perform pg_temp.denied($q$select public.lms_zoom_manage(pg_temp.fixture(960),'cancel','{}')$q$,'42501');
  perform pg_temp.actor(6);
  perform pg_temp.assert(public.lms_zoom_join(pg_temp.fixture(960)) is null,'pending enrolment cannot join');
  perform pg_temp.actor(3);
  perform pg_temp.assert(public.lms_zoom_join(pg_temp.fixture(960),true) is not null,'assigned instructor may inspect attendee mapping');
  perform public.lms_zoom_manage(pg_temp.fixture(960),'associate','{"meeting":"123456789"}');
end;
$$;
select 'ok 1 - join window, scoped classroom management and no raw URL column';

reset role;
do $$
declare j record; r uuid;
begin
  select * into j from public.lms_zoom_claim();
  perform pg_temp.assert(j.kind='associate' and j.meeting='123456789','queued meeting is leased to worker');
  perform pg_temp.assert(not exists(select 1 from public.lms_zoom_claim()),'second worker cannot claim leased job');
  perform pg_temp.assert(not public.lms_zoom_finish(j.id,pg_temp.fixture(965),'meeting_ready','{}'),'foreign lease denied');
  perform pg_temp.assert(public.lms_zoom_finish(j.id,j.lease,'meeting_ready','{"meeting":"123456789","join_url":"https://zoom.us/j/123456789"}'),'attendee URL stored after association');
  perform pg_temp.assert(public.lms_zoom_enqueue_recordings('123456789','fixture-instance','["fixture-file"]')=1,'cloud recording queued');
  perform pg_temp.assert(public.lms_zoom_enqueue_recordings('123456789','fixture-instance','["fixture-file"]')=0,'duplicate file ignored');
  select * into j from public.lms_zoom_claim();
  perform public.lms_zoom_finish(j.id,j.lease,'allocation','{}');
  perform public.lms_zoom_finish(j.id,j.lease,'asset',jsonb_build_object('guid',pg_temp.fixture(966)));
  perform public.lms_zoom_finish(j.id,j.lease,'processing','{}');
  perform pg_temp.assert(not exists(select 1 from public.lms_zoom_claim()),'processing polls are delayed');
  update lms_private.zoom_jobs set next_attempt=now() where id=j.id;
  select * into j from public.lms_zoom_claim();
  perform public.lms_zoom_finish(j.id,j.lease,'ready','{"provider":"bunny-stream:12","duration":345}');
  perform pg_temp.assert((select status='ready' and released_at is null from public.zoom_recordings where zoom_recording_id='fixture-file'),'processing ready awaits publication');
end;
$$;
select 'ok 2 - recording idempotency, leasing, polling and staff publication gate';

set local role authenticated;
do $$
declare r uuid;
begin
  perform pg_temp.actor(4);
  perform pg_temp.assert((select count(*)=0 from public.zoom_recordings where title='Live workshop recording'),'unpublished recording inaccessible');
  perform pg_temp.actor(2);
  select id into strict r from public.zoom_recordings where title='Live workshop recording';
  perform public.lms_zoom_manage(pg_temp.fixture(960),'publish',jsonb_build_object('recording',r));
  perform pg_temp.actor(5);
  perform pg_temp.assert((select count(*)=0 from public.zoom_recordings where id=r),'published recording still isolated to its cohort');
  perform pg_temp.actor(4);
  perform pg_temp.assert((select count(*)=1 from public.zoom_recordings where id=r),'eligible learner sees published recording');
  perform pg_temp.actor(3);
  perform public.lms_zoom_manage(pg_temp.fixture(960),'cancel','{}');
  perform pg_temp.actor(4);
  perform pg_temp.assert(public.lms_zoom_join(pg_temp.fixture(960)) is null,'cancelled session closes joining immediately');
end;
$$;
select 'ok 3 - recording cohort isolation and fail-closed cancellation';
rollback;
