begin;

create function pg_temp.fixture(n integer) returns uuid language sql immutable
as $$ select ('00000000-0000-4600-8000-' || lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.actor(n integer, assurance text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture(n),'role','authenticated',
    'session_id',pg_temp.fixture(100+n),'aal',assurance)::text,true)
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
insert into public.assignment_submissions(id,assignment_id,enrolment_id,course_id,attempt_number,status,submitted_at)
values
  (pg_temp.fixture(201),pg_temp.fixture(87),pg_temp.fixture(72),pg_temp.fixture(11),1,'submitted',now()),
  (pg_temp.fixture(202),pg_temp.fixture(87),pg_temp.fixture(74),pg_temp.fixture(11),1,'submitted',now());
insert into public.programmes(slug,title) select 'dashboard-test-'||n,'ZZ test catalogue '||lpad(n::text,2,'0')
  from generate_series(1,25) n;
insert into public.payments(order_id,provider,provider_payment_id,currency,amount_minor,status,settled_at)
values
  (pg_temp.fixture(60),'stripe','local-report-refund','GBP',500,'refunded',now()),
  (pg_temp.fixture(60),'stripe','local-report-old','GBP',700,'succeeded',now()-interval '13 months');

select '1..8';
set local role anon;
select pg_temp.denied('select * from public.lms_dashboard_revenue()','42501');
select pg_temp.denied('select public.lms_dashboard_support_url()','42501');
select 'ok 1 - anonymous sessions have no dashboard RPC grants';

set local role authenticated;
do $$
begin
  perform pg_temp.actor(4);
  perform pg_temp.denied('select * from public.lms_dashboard_summary()','42501');
  perform pg_temp.denied('select * from public.lms_dashboard_revenue()','42501');
  perform pg_temp.denied($q$select * from public.lms_dashboard_list('students','','',true,1)$q$,'42501');
  perform pg_temp.denied($q$select * from public.lms_dashboard_roster(pg_temp.fixture(51),1)$q$,'42501');
  perform pg_temp.denied($q$select public.lms_dashboard_grade(pg_temp.fixture(88),100,'self-assigned')$q$,'42501');
  perform pg_temp.denied($q$select public.lms_dashboard_certificate('issue',pg_temp.fixture(71))$q$,'42501');
  perform pg_temp.actor(2);
  perform pg_temp.denied('select * from public.lms_dashboard_revenue()','42501');
  perform pg_temp.actor(2,'aal2');
  perform pg_temp.assert((select active_enrolments=3 and pending_enrolments=1 from public.lms_dashboard_summary()),'verified payment and pending approval remain separate');
  perform pg_temp.assert((select summary.students=(select coalesce(max(total),0) from public.lms_dashboard_list('students','','',true,1))
    from public.lms_dashboard_summary() summary),'student summary matches the live account list');
  perform pg_temp.assert((select count(*)=1 and min(currency)='GBP' and min(amount_minor)='25000' and sum(payments)=1
    from public.lms_dashboard_revenue()),'revenue includes only successful in-period settlements');
  perform pg_temp.assert((select count(id)=3 from public.lms_dashboard_list('enrolments','','active',true,1)),
    'active summary matches active enrolment filter');
  perform pg_temp.assert((select count(id)=1 from public.lms_dashboard_list('enrolments','','pending',true,1)),
    'payment success did not change pending status');
  perform pg_temp.assert((select count(*)=1 and min(id) is null from public.lms_dashboard_list('payments','%','',true,1)),
    'search treats wildcard characters literally');
  perform pg_temp.denied($q$select * from public.lms_dashboard_list('settings','','',true,1)$q$,'42501');
  perform pg_temp.denied($q$select * from public.lms_dashboard_list('audit','','',true,1)$q$,'42501');
end;
$$;
select 'ok 2 - admin reports, aggregate payment states and MFA boundary';

do $$
declare area text;
begin
  perform pg_temp.actor(2,'aal2');
  foreach area in array array['programmes','students','instructors','cohorts','performance','assignments','assessments','videos','resources','certificates']
  loop
    perform * from public.lms_dashboard_list(area,'','',false,1);
  end loop;
  perform pg_temp.assert((select count(id)=20 and min(total)=25 and min(label)='ZZ test catalogue 01'
    from public.lms_dashboard_list('programmes','ZZ TEST','draft',true,1)), 'first page is filtered, sorted and bounded');
  perform pg_temp.assert((select count(id)=5 and min(total)=25 and min(label)='ZZ test catalogue 21'
    from public.lms_dashboard_list('programmes','ZZ TEST','draft',true,2)), 'second page continues in stable order');
  perform pg_temp.assert((select id is null and total=25 from public.lms_dashboard_list('programmes','ZZ TEST','draft',true,3)),
    'past-end page retains the true count');
end;
$$;
select 'ok 3 - management sections and server-side filtering, sorting and pagination';

do $$
begin
  perform pg_temp.actor(3);
  perform pg_temp.assert((select count(id)=2 from public.lms_dashboard_roster(pg_temp.fixture(51),1)),
    'instructor sees only their cohort roster');
  perform pg_temp.assert((select id is null and total=2 from public.lms_dashboard_roster(pg_temp.fixture(51),2)),
    'roster retains total if requested page is empty');
  perform pg_temp.denied($q$select * from public.lms_dashboard_roster(pg_temp.fixture(52),1)$q$,'42501');
  perform pg_temp.denied($q$select * from public.lms_dashboard_roster(pg_temp.fixture(11),1,true)$q$,'42501');
  perform pg_temp.denied($q$select public.lms_dashboard_grade(pg_temp.fixture(201),82,'other cohort')$q$,'42501');
  perform pg_temp.denied($q$select public.lms_dashboard_grade(pg_temp.fixture(202),82,'unassigned self-paced learner')$q$,'42501');
  perform pg_temp.denied($q$select public.lms_dashboard_grade(pg_temp.fixture(88),82,'draft work')$q$,'23514');
end;
$$;
select 'ok 4 - course, cohort and draft grading boundaries';

reset role;
update public.assignment_submissions set status='submitted', submitted_at=now() where id=pg_temp.fixture(88);
insert into public.programme_instructors(programme_id,instructor_id) values(pg_temp.fixture(10),pg_temp.fixture(3));

set local role authenticated;
do $$
declare grade_id uuid;
begin
  perform pg_temp.actor(3);
  perform pg_temp.assert((select count(id)=1 from public.lms_dashboard_roster(pg_temp.fixture(11),1,true)),
    'programme instructor can see the self-paced learner without exposing cohorts');
  perform pg_temp.assert((select count(*)=1 from public.profiles where id=pg_temp.fixture(7)), 'assigned learner name visible');
  perform pg_temp.assert((select count(*)=0 from public.profiles where id=pg_temp.fixture(5)), 'other cohort profile remains private');
  perform pg_temp.denied($q$select public.lms_dashboard_grade(pg_temp.fixture(201),82,'other cohort after programme assignment')$q$,'42501');
  perform pg_temp.denied($q$select public.lms_dashboard_grade(pg_temp.fixture(88),100.001,'invalid score')$q$,'23514');
  perform public.lms_dashboard_grade(pg_temp.fixture(202),95,'Self-paced feedback');
  grade_id:=public.lms_dashboard_grade(pg_temp.fixture(88),82.5,'First grade');
  perform pg_temp.assert(public.lms_dashboard_grade(pg_temp.fixture(88),90,'Updated feedback')=grade_id,'grade updates in place');
  perform pg_temp.actor(4);
  perform pg_temp.assert((select score_percent=90 and feedback='Updated feedback' and published_at is not null from public.grades where id=grade_id),'owner sees published feedback');
  perform pg_temp.assert((select status='graded' from public.assignment_submissions where id=pg_temp.fixture(88)),'grading updates submission state');
  perform pg_temp.actor(5);
  perform pg_temp.assert((select count(*)=0 from public.grades where id=grade_id),'other learner cannot see grade');
end;
$$;
select 'ok 5 - grading, feedback release and individual learner isolation';

do $$
begin
  perform pg_temp.actor(2,'aal2');
  perform pg_temp.denied($q$select public.lms_dashboard_certificate('issue',pg_temp.fixture(71))$q$,'23514');
end;
$$;
reset role;
update public.quiz_attempts set status='graded' where id=pg_temp.fixture(85);
update public.grades set published_at=now() where quiz_attempt_id=pg_temp.fixture(85);
insert into public.student_progress(enrolment_id,lesson_id,course_id,completed_at)
  select pg_temp.fixture(71),l.id,l.course_id,now() from public.lessons l join public.modules m on m.id=l.module_id
  where l.course_id=pg_temp.fixture(11) and l.status='published' and m.status='published';

set local role authenticated;
do $$
declare cert uuid;
begin
  perform pg_temp.actor(2,'aal2');
  cert:=public.lms_dashboard_certificate('issue',pg_temp.fixture(71));
  perform pg_temp.assert(public.lms_dashboard_certificate('issue',pg_temp.fixture(71))=cert,'certificate issuance is retry-safe');
  perform pg_temp.actor(5);
  perform pg_temp.assert((select count(*)=0 from public.certificates where id=cert),'certificate stays private');
  perform pg_temp.actor(4);
  perform pg_temp.assert((select recipient_name='Local cohort learner A' and revoked_at is null from public.certificates where id=cert),'learner owns certificate');
  perform pg_temp.actor(2,'aal2');
  perform public.lms_dashboard_certificate('revoke',cert);
  perform pg_temp.assert((select revoked_at is not null from public.certificates where id=cert),'staff revocation persists');
end;
$$;
select 'ok 6 - certificate completion gate, privacy, idempotency and revocation';

do $$
begin
  perform pg_temp.actor(2,'aal2');
  perform pg_temp.denied($q$select public.lms_dashboard_support('https://academy.example/support')$q$,'42501');
  perform pg_temp.actor(1,'aal2');
  perform pg_temp.denied($q$select public.lms_dashboard_support('javascript:alert(1)')$q$,'22023');
  perform public.lms_dashboard_support('https://academy.example/support');
  perform pg_temp.assert((select count(id)=4 from public.lms_dashboard_list('audit','','',true,1)
    where label like 'assignment.grade%' or label like 'settings.%'),'privileged operations were audited');
  perform pg_temp.actor(4);
  perform pg_temp.assert(public.lms_dashboard_support_url()='https://academy.example/support','learner reads only safe support setting');
  perform pg_temp.assert((select count(*)=0 from public.platform_settings),'student cannot enumerate underlying platform settings');
end;
$$;
select 'ok 7 - support configuration, privacy and audit trail';

reset role;
update public.profiles set suspended_at=now() where id=pg_temp.fixture(2);
set local role authenticated;
do $$
begin
  perform pg_temp.actor(2,'aal2');
  perform pg_temp.denied('select * from public.lms_dashboard_summary()','42501');
  perform pg_temp.denied($q$select public.lms_dashboard_grade(pg_temp.fixture(88),100,'suspended')$q$,'42501');
  perform pg_temp.assert(public.lms_dashboard_support_url() is null,'suspended session sees no settings');
end;
$$;
select 'ok 8 - suspension invalidates dashboard reporting and mutations';

rollback;
