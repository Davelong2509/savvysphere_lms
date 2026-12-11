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

select '1..4';
set local role authenticated;
do $$
declare notice uuid;
begin
  perform pg_temp.actor(4);
  insert into public.notification_preferences(user_id,learning_email) values(pg_temp.fixture(4),true);
  perform pg_temp.denied($q$insert into public.notification_preferences(user_id) values(pg_temp.fixture(5))$q$,'42501');
  perform pg_temp.denied($q$select public.lms_claim_communication_jobs(10)$q$,'42501');
  perform pg_temp.denied($q$select public.lms_set_communication_setting('whatsapp','{}')$q$,'42501');
  update public.notifications set read_at=now() where id=pg_temp.fixture(92);
  perform pg_temp.assert((select read_at is not null from public.notifications where id=pg_temp.fixture(92)),'own notification can be read');
  perform pg_temp.actor(2);
  notice:=public.lms_publish_programme_announcement(pg_temp.fixture(10),'Practice clinic','New study clinic materials.');
  perform pg_temp.actor(4);
  perform pg_temp.assert((select count(*)=1 from public.announcements where id=notice),'programme member can read announcement');
  perform pg_temp.actor(6);
  perform pg_temp.assert((select count(*)=0 from public.announcements where id=notice),'pending learner cannot read programme announcement');
end;
$$;
select 'ok 1 - preferences, scoped announcements and authenticated worker boundary';

reset role;
set local role service_role;
select public.lms_collect_learning_notices();
select public.lms_collect_learning_notices();
reset role;
do $$
declare job record; provider uuid := pg_temp.fixture(940); log_id uuid;
begin
  perform pg_temp.assert((select count(*)=1 from public.notifications where recipient_id=pg_temp.fixture(4) and kind='announcement' and message='Practice clinic'),'notice materialisation deduplicated');
  select j.id into log_id from lms_private.communication_jobs j join public.email_delivery_logs l on l.id=j.id
    where l.recipient_id=pg_temp.fixture(4) and l.template='announcement' and j.title='Practice clinic';
  select * into job from public.lms_claim_communication_jobs(20) j where j.id=log_id;
  perform pg_temp.assert(job.lease is not null and job.attempts=1,'first claim has lease and attempt number');
  perform pg_temp.assert(not exists(select 1 from public.lms_claim_communication_jobs(20) x where x.id=log_id),'leased job not reclaimed');
  perform public.lms_finish_communication_job(log_id,job.lease,'retry');
  perform pg_temp.assert((select status='queued' and attempt_count=1 from public.email_delivery_logs where id=log_id),'transient errors rescheduled');
  update lms_private.communication_jobs set next_attempt_at=now() where id=log_id;
  select * into job from public.lms_claim_communication_jobs(20) j where j.id=log_id;
  perform public.lms_record_email_delivery(provider,'delivered');
  perform public.lms_finish_communication_job(log_id,job.lease,'accepted',provider::text);
  perform public.lms_record_email_delivery(provider,'failed');
  perform pg_temp.assert((select status='delivered' and attempt_count=2 from public.email_delivery_logs where id=log_id),'delivery retained after out-of-order event');
end;
$$;
select 'ok 2 - outbox deduplication, claim isolation, retries and delivery reconciliation';

set local role authenticated;
do $$
begin
  perform pg_temp.actor(1);
  perform public.lms_set_communication_setting('whatsapp','{"number":"+2348001234567","enquiry":"Hello","payment":"Order {reference}"}');
  perform public.lms_set_communication_setting('whatsapp','{"enquiry":"Governance enquiry"}',pg_temp.fixture(10));
  perform pg_temp.assert((select programme_enquiry='Governance enquiry' from public.lms_whatsapp_configuration(pg_temp.fixture(10))),
    'programme-specific enquiry persisted');
end;
$$;
select 'ok 3 - authorised WhatsApp configuration';
reset role;
update public.quiz_attempts set status='graded' where id=pg_temp.fixture(85);
update public.grades set published_at=now() where quiz_attempt_id=pg_temp.fixture(85);
update public.assignment_submissions set status='graded',submitted_at=now() where id=pg_temp.fixture(88);
insert into public.grades(submission_id,score_percent,published_at) values(pg_temp.fixture(88),80,now());
insert into public.student_progress(enrolment_id,lesson_id,course_id,completed_at)
select pg_temp.fixture(71),l.id,l.course_id,now()
from public.lessons l join public.modules m on m.id=l.module_id where l.course_id=pg_temp.fixture(11)
  and l.status='published' and m.status='published';
set local role authenticated;
do $$
declare first uuid; second uuid; first_ref uuid; second_ref uuid;
begin
  perform pg_temp.actor(2);
  perform public.lms_set_communication_setting('certificate','{"enabled":true,"minimum_assignment":"90","heading":"Certificate of completion"}');
  perform pg_temp.denied($q$select public.lms_dashboard_certificate('issue',pg_temp.fixture(71))$q$,'23514');
  perform public.lms_set_communication_setting('certificate','{"enabled":true,"minimum_assignment":"70","heading":"Programme completion","signatory":"Approved faculty"}');
  first:=public.lms_dashboard_certificate('issue',pg_temp.fixture(71));
  select verification_code into first_ref from public.certificates where id=first;
  perform pg_temp.assert((select programme_id=pg_temp.fixture(10) and signatory='Approved faculty' from public.certificates where id=first),
    'certificate snapshots programme and template');
  second:=public.lms_dashboard_certificate('reissue',first);
  perform pg_temp.assert(public.lms_dashboard_certificate('reissue',first)=second,'reissuing is idempotent');
  select verification_code into second_ref from public.certificates where id=second;
  perform pg_temp.assert(first_ref<>second_ref,'replacement gets a new reference');
  perform pg_temp.assert((select state='revoked' and initials is null from public.lms_verify_certificate(first_ref)),'revoked record provides no learner details');
  perform pg_temp.assert((select state='valid' and initials is not null from public.lms_verify_certificate(second_ref)),'replacement is independently verifiable');
end;
$$;
select 'ok 4 - requirements, issuance, reissue and limited public verification';
rollback;
