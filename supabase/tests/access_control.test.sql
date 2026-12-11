begin;

create function pg_temp.fixture(n integer) returns uuid
language sql immutable as $$ select ('00000000-0000-4600-8000-' || lpad(n::text, 12, '0'))::uuid $$;
insert into auth.sessions(id,user_id)
select pg_temp.fixture(100+n),pg_temp.fixture(n) from generate_series(1,7) n;

create function pg_temp.actor(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', pg_temp.fixture(n), 'role', 'authenticated', 'session_id', pg_temp.fixture(100+n),
    'aal', case when n in (1,2) then 'aal2' else 'aal1' end,
    'user_metadata', jsonb_build_object('role', 'super_admin')
  )::text, true);
end;
$$;
create function pg_temp.assert(condition boolean, label text) returns void language plpgsql as $$
begin
  if condition is distinct from true then
    raise exception 'Failed assertion: %', label;
  end if;
end;
$$;
create function pg_temp.expect_error(statement text, expected text, label text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlstate = expected then return; end if;
    raise exception 'Failed assertion: %, expected %, got %: %', label, expected, sqlstate, sqlerrm;
  end;
  raise exception 'Failed assertion: %, statement unexpectedly succeeded', label;
end;
$$;

-- Storage rows model object metadata only. Test a broad unrelated policy to verify the restrictive fences.
insert into storage.objects (bucket_id, name) values
  ('lms-learning-resources', 'fixtures/ownership.pdf'),
  ('lms-learning-resources', 'fixtures/later.pdf'),
  ('lms-learning-resources', 'fixtures/unregistered.pdf'),
  ('lms-assignment-submissions', 'fixtures/cleared.pdf'),
  ('lms-assignment-submissions', 'fixtures/quarantine.pdf');
create policy test_broad_objects on storage.objects for all to authenticated, anon using (true) with check (true);
create policy test_broad_buckets on storage.buckets for all to authenticated, anon using (true) with check (true);
insert into public.audit_logs (action, entity_type) values ('fixture.audit', 'verification');
insert into public.payment_events (payment_id, provider, provider_event_id, event_type, occurred_at)
values (pg_temp.fixture(61), 'stripe', 'test_synthetic_event', 'test', now());

do $$
begin
  perform pg_temp.assert((select count(*) = 55 and bool_and(relrowsecurity) from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r'), 'all 55 LMS tables have RLS');
  perform pg_temp.assert((select count(*) = 2 and bool_and(not public) from storage.buckets
    where id in ('lms-learning-resources', 'lms-assignment-submissions')), 'LMS buckets are private');
  perform pg_temp.expect_error($q$ insert into public.payment_events (provider, provider_event_id, event_type, occurred_at)
    values ('stripe', 'test_synthetic_event', 'test', now()) $q$, '23505', 'provider events are idempotent');
  perform pg_temp.expect_error($q$ insert into public.payment_events (payment_id, provider, provider_event_id, event_type, occurred_at)
    values (pg_temp.fixture(61), 'other', 'different_provider', 'test', now()) $q$, '23503', 'payment event provider must agree');
  perform pg_temp.expect_error($q$ update public.enrolments set status = 'approved', approved_at = now()
    where id = pg_temp.fixture(73) $q$, '23514', 'manual approval requires an approver');
  perform pg_temp.expect_error($q$ update public.enrolments
    set status = 'approved', approved_at = now(), approved_by = student_id
    where id = pg_temp.fixture(73) $q$, '23514', 'approval cannot be self-assigned');
  perform pg_temp.expect_error($q$ update public.enrolments set manual_approval_required = false
    where id = pg_temp.fixture(73) $q$, '23514', 'manual approval snapshot is immutable');
  perform pg_temp.expect_error($q$ insert into public.cohort_lesson_releases (cohort_id, lesson_id, course_id, releases_at)
    values (pg_temp.fixture(51), pg_temp.fixture(45), pg_temp.fixture(11), now()) $q$,
    '23503', 'cross-course release fails foreign key');
end;
$$;
select '1..8';
select 'ok 1 - schema boundaries and lifecycle constraints';

set local role anon;
do $$
begin
  perform pg_temp.expect_error('select * from public.courses', '42501', 'anonymous catalogue is denied');
  perform pg_temp.assert((select count(*) = 0 from storage.objects), 'anonymous Storage policy fences both buckets');
  perform pg_temp.expect_error($q$ insert into storage.objects (bucket_id, name)
    values ('lms-learning-resources', 'anonymous.pdf') $q$, '42501', 'anonymous upload denied despite broad policy');
end;
$$;
select 'ok 2 - anonymous grants and private storage';

set local role authenticated;
do $$
declare affected integer;
begin
  perform pg_temp.actor(4);
  perform pg_temp.assert((select count(*) = 1 from public.profiles), 'learner reads only own profile');
  perform pg_temp.assert((select count(*) = 1 from public.lessons where id = pg_temp.fixture(41)), 'released lesson is readable');
  perform pg_temp.assert((select count(*) = 1 from public.lessons), 'other cohort, future, unpublished and draft content are hidden');
  perform pg_temp.assert((select count(*) = 1 from public.cohort_schedule_items), 'cohort schedule scoped');
  perform pg_temp.assert((select count(id) = 1 from public.zoom_recordings), 'released cohort recording is visible');
  perform pg_temp.assert((select count(*) = 1 from public.quiz_questions), 'released quiz is visible');
  perform pg_temp.assert((select count(*) = 0 from public.grades), 'unpublished feedback is hidden');
  perform pg_temp.assert((select count(*) = 1 from public.notifications where id=pg_temp.fixture(92)), 'own notification visible');
  perform pg_temp.assert((select count(*) = 1 from public.announcements), 'own cohort announcement visible');
  perform pg_temp.assert((select count(*) = 2 from storage.objects), 'only registered released resources and cleared submissions are visible');
  perform pg_temp.expect_error('select * from public.quiz_answer_keys', '42501', 'quiz key restricted');
  perform pg_temp.expect_error('select * from public.invitations', '42501', 'invitation digest restricted');
  perform pg_temp.expect_error('select * from public.video_assets', '42501', 'provider media locator restricted');
  perform pg_temp.expect_error('select zoom_recording_id from public.zoom_recordings', '42501', 'provider recording locator restricted');
  perform pg_temp.expect_error('select * from public.live_class_connections', '42501', 'meeting provider mapping restricted');
  perform pg_temp.expect_error($q$ insert into public.user_roles (user_id, role_code)
    values (pg_temp.fixture(4), 'super_admin') $q$, '42501', 'student cannot self-assign role');
  perform pg_temp.expect_error($q$ update public.enrolments set status = 'approved' $q$, '42501', 'enrolment writes require trusted server');
  perform pg_temp.expect_error($q$ insert into storage.objects (bucket_id, name)
    values ('lms-assignment-submissions', 'fixtures/new.pdf') $q$, '42501', 'authenticated upload cannot bypass server');
  update storage.objects set name = 'tampered.pdf' where name = 'fixtures/ownership.pdf';
  get diagnostics affected = row_count;
  perform pg_temp.assert(affected = 0, 'rename blocked despite broad policy');
  delete from storage.objects where name = 'fixtures/cleared.pdf';
  get diagnostics affected = row_count;
  perform pg_temp.assert(affected = 0, 'direct storage metadata deletion blocked despite broad policy');
  update storage.buckets set public = true where id = 'lms-learning-resources';
  get diagnostics affected = row_count;
  perform pg_temp.assert(affected = 0, 'authenticated users cannot change bucket visibility');
  update public.profiles set display_name = 'Edited local name' where id = pg_temp.fixture(4);
  get diagnostics affected = row_count;
  perform pg_temp.assert(affected = 1, 'profile safe-column update succeeds');
  update public.profiles set display_name = 'Other name' where id = pg_temp.fixture(5);
  get diagnostics affected = row_count;
  perform pg_temp.assert(affected = 0, 'profile update cannot affect another learner');
  perform pg_temp.expect_error($q$ update public.profiles set id = pg_temp.fixture(5) $q$,
    '42501', 'profile ownership column cannot be rewritten');
  insert into public.student_progress (enrolment_id, lesson_id, course_id, position_seconds)
    values (pg_temp.fixture(71), pg_temp.fixture(41), pg_temp.fixture(11), 10);
  update public.student_progress set position_seconds = 20 where enrolment_id = pg_temp.fixture(71);
  get diagnostics affected = row_count;
  perform pg_temp.assert(affected = 1, 'learner may update own released playback bookmark');
  perform pg_temp.expect_error($q$ update public.student_progress set completed_at = now() $q$,
    '42501', 'student cannot mark authoritative completion');
  perform pg_temp.expect_error($q$ insert into public.student_progress (enrolment_id, lesson_id, course_id)
    values (pg_temp.fixture(71), pg_temp.fixture(42), pg_temp.fixture(11)) $q$,
    '42501', 'future lesson progress cannot be recorded');
  perform pg_temp.expect_error($q$ insert into public.student_progress (enrolment_id, lesson_id, course_id)
    values (pg_temp.fixture(72), pg_temp.fixture(42), pg_temp.fixture(11)) $q$,
    '42501', 'another learner enrolment cannot be used');
end;
$$;
select 'ok 3 - learner ownership, content release, column grants and storage writes';

do $$
begin
  perform pg_temp.actor(5);
  perform pg_temp.assert((select count(*) = 1 from public.lessons where id = pg_temp.fixture(42)), 'second cohort lesson independently released');
  perform pg_temp.assert((select count(*) = 1 from public.lessons), 'first cohort lesson hidden from second cohort');
  perform pg_temp.assert((select count(*) = 0 from public.quiz_attempts), 'cross-student attempts denied');
  perform pg_temp.assert((select count(*) = 0 from public.student_progress), 'cross-student progress denied');
  perform pg_temp.assert((select count(*) = 0 from public.assignment_submissions), 'cross-student submissions denied');
  perform pg_temp.assert((select count(*) = 0 from public.grades), 'cross-student grades denied');
  perform pg_temp.assert((select count(*) = 0 from public.notifications where id=pg_temp.fixture(92)), 'cross-student notifications denied');
  perform pg_temp.assert((select count(id) = 0 from public.payments), 'cross-student payment summaries denied');
  perform pg_temp.assert((select count(*) = 0 from storage.objects where name like '%cleared.pdf'), 'cross-student files denied');
  perform pg_temp.actor(7);
  perform pg_temp.assert((select count(*) = 2 from public.lessons), 'self-paced access skips cohort release');
  perform pg_temp.assert((select count(id) = 0 from public.zoom_recordings), 'self-paced enrolment grants no cohort recording');
end;
$$;
select 'ok 4 - cross-cohort and cross-learner isolation with self-paced access';

do $$
begin
  perform pg_temp.actor(3);
  perform pg_temp.assert((select count(*) = 1 from public.cohorts), 'instructor sees assigned cohort');
  perform pg_temp.assert((select count(*) = 0 from public.enrolments where id = pg_temp.fixture(72)), 'instructor cannot read unassigned students');
  perform pg_temp.assert((select count(*) = 1 from public.grades where id = pg_temp.fixture(86)), 'instructor can review scoped draft feedback');
  perform pg_temp.assert((select count(*) = 0 from public.orders), 'instructor cannot read billing');
  perform pg_temp.actor(2);
  perform pg_temp.assert((select count(*) = 1 from public.orders), 'admin can read billing');
  perform pg_temp.assert((select count(*) = 0 from public.audit_logs), 'admin has no super administrator audit grant');
  perform pg_temp.assert((select count(*) = 0 from public.platform_settings), 'admin has no settings grant');
  perform pg_temp.expect_error($q$ insert into public.user_roles (user_id, role_code)
    values (pg_temp.fixture(2), 'super_admin') $q$, '42501', 'admin cannot self-promote');
  perform pg_temp.actor(1);
  perform pg_temp.assert((select count(*) = 1 from public.audit_logs), 'super administrator can read audit');
  perform pg_temp.assert((select count(*) = 1 from public.platform_settings), 'super administrator can read settings');
  perform pg_temp.assert((select count(*) = 4 from public.roles), 'super administrator can inspect full role membership model');
end;
$$;
select 'ok 5 - instructor, administrator and super administrator scopes';

do $$
begin
  perform pg_temp.actor(6);
  perform pg_temp.assert((select count(id) = 1 from public.payments where status = 'succeeded'), 'payment reflected independently');
  perform pg_temp.assert((select count(*) = 0 from public.lessons), 'paid learner awaiting approval cannot read lessons');
  perform pg_temp.assert((select count(*) = 0 from storage.objects), 'paid learner awaiting approval cannot read LMS files');
end;
$$;

reset role;
insert into public.access_entitlements (enrolment_id, status)
values (pg_temp.fixture(73), 'active');
set local role authenticated;
do $$
begin
  perform pg_temp.actor(6);
  perform pg_temp.assert((select count(*) = 0 from public.lessons), 'premature active entitlement cannot bypass manual approval');
end;
$$;
reset role;
delete from public.access_entitlements where enrolment_id = pg_temp.fixture(73);
update public.enrolments set status = 'approved', approved_at = now(), approved_by = pg_temp.fixture(2)
where id = pg_temp.fixture(73);
set local role authenticated;
do $$
begin
  perform pg_temp.actor(6);
  perform pg_temp.assert((select count(*) = 0 from public.lessons), 'approval alone grants no content without an entitlement');
end;
$$;
reset role;
insert into public.access_entitlements (enrolment_id, status)
values (pg_temp.fixture(73), 'active');
set local role authenticated;
do $$
begin
  perform pg_temp.actor(6);
  perform pg_temp.assert((select count(*) = 1 from public.lessons), 'approved learner with active entitlement sees released content');
end;
$$;
reset role;
update public.access_entitlements set status = 'revoked' where enrolment_id = pg_temp.fixture(73);
update public.access_entitlements set starts_at = now() - interval '1 hour', expires_at = now()
where enrolment_id = pg_temp.fixture(74);
update public.grades set published_at = now() where id = pg_temp.fixture(86);
set local role authenticated;
do $$
begin
  perform pg_temp.actor(6);
  perform pg_temp.assert((select count(*) = 0 from public.lessons), 'revocation blocks previously permitted content');
  perform pg_temp.assert((select count(*) = 0 from storage.objects), 'revocation blocks direct Storage reads');
  perform pg_temp.actor(7);
  perform pg_temp.assert((select count(*) = 0 from public.lessons), 'expired entitlement cannot be used');
  perform pg_temp.actor(4);
  perform pg_temp.assert((select count(*) = 1 from public.grades), 'published feedback visible to owner');
end;
$$;
select 'ok 6 - successful payment, approval, activation, expiry and revocation';

set local role service_role;
do $$
begin
  perform pg_temp.expect_error($q$ delete from public.audit_logs $q$, '42501', 'service API cannot delete audit history');
  perform pg_temp.expect_error($q$ update public.audit_logs set action = 'rewrite' $q$, '42501', 'audit history cannot be rewritten');
  perform pg_temp.assert((select count(*) = 1 from public.payment_events), 'trusted service can reconcile provider events');
end;
$$;
select 'ok 7 - sensitive accounting and append-only audit grants';

reset role;
set local role authenticated;
do $$
begin
  perform pg_temp.actor(4);
  perform pg_temp.assert(not lms_private.has_permission('settings.manage'), 'editable JWT metadata cannot grant role permissions');
  perform pg_temp.expect_error('select lms_private.create_profile()', '42501', 'privileged trigger cannot be invoked by a client');
end;
$$;
select 'ok 8 - privileged permissions derive from protected assignments';

rollback;
