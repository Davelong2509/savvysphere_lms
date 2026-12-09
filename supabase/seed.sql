-- Load only into an isolated local database with the explicit opt-in in TESTING.md.
begin;

do $$
begin
  if current_setting('lms.enable_development_seed', true) is distinct from 'on' then
    raise exception 'Development seed requires an explicit local-session opt-in';
  end if;
end;
$$;

create function pg_temp.fixture(n integer) returns uuid
language sql immutable as $$ select ('00000000-0000-4600-8000-' || lpad(n::text, 12, '0'))::uuid $$;

insert into auth.users (id, aud, role, email, email_confirmed_at, created_at, updated_at)
select pg_temp.fixture(n), 'authenticated', 'authenticated',
  'lms-fixture-' || n || '@example.invalid', now(), now(), now()
from generate_series(1, 7) n
on conflict (id) do nothing;

update public.profiles
set display_name = fixtures.display_name
from (values (1, 'Local super administrator'), (2, 'Local administrator'),
  (3, 'Local instructor'), (4, 'Local cohort learner A'), (5, 'Local cohort learner B'),
  (6, 'Local pending buyer'), (7, 'Local self-paced learner')) fixtures(n, display_name)
where id = pg_temp.fixture(fixtures.n);

insert into public.user_roles (user_id, role_code) values
  (pg_temp.fixture(1), 'super_admin'), (pg_temp.fixture(2), 'admin'), (pg_temp.fixture(3), 'instructor'),
  (pg_temp.fixture(4), 'student'), (pg_temp.fixture(5), 'student'),
  (pg_temp.fixture(6), 'student'), (pg_temp.fixture(7), 'student')
on conflict do nothing;

insert into public.programmes (id, slug, title, status)
values (pg_temp.fixture(10), 'local-data-programme', 'Development Data Programme', 'published')
on conflict (id) do nothing;
insert into public.courses (id, slug, title, status) values
  (pg_temp.fixture(11), 'local-governance', 'Development Data Governance', 'published'),
  (pg_temp.fixture(12), 'local-unpublished', 'Development Unpublished Course', 'draft')
on conflict (id) do nothing;
insert into public.programme_courses values (pg_temp.fixture(10), pg_temp.fixture(11), 1)
on conflict do nothing;
insert into public.offerings (id, course_id, mode, status, manual_approval_required) values
  (pg_temp.fixture(20), pg_temp.fixture(11), 'instructor_led', 'published', true),
  (pg_temp.fixture(21), pg_temp.fixture(11), 'self_paced', 'published', false)
on conflict (id) do nothing;
insert into public.course_prices (id, offering_id, currency, amount_minor, provider_price_id) values
  (pg_temp.fixture(22), pg_temp.fixture(20), 'GBP', 25000, 'local_synthetic_price')
on conflict (id) do nothing;
insert into public.modules (id, course_id, title, position, status) values
  (pg_temp.fixture(30), pg_temp.fixture(11), 'Development Module', 1, 'published'),
  (pg_temp.fixture(31), pg_temp.fixture(11), 'Draft Module', 2, 'draft'),
  (pg_temp.fixture(32), pg_temp.fixture(12), 'Unpublished Course Module', 1, 'published')
on conflict (id) do nothing;
insert into public.lessons (id, module_id, course_id, title, position, status) values
  (pg_temp.fixture(41), pg_temp.fixture(30), pg_temp.fixture(11), 'Data ownership', 1, 'published'),
  (pg_temp.fixture(42), pg_temp.fixture(30), pg_temp.fixture(11), 'Later release', 2, 'published'),
  (pg_temp.fixture(43), pg_temp.fixture(30), pg_temp.fixture(11), 'Draft lesson', 3, 'draft'),
  (pg_temp.fixture(44), pg_temp.fixture(31), pg_temp.fixture(11), 'Lesson in draft module', 1, 'published'),
  (pg_temp.fixture(45), pg_temp.fixture(32), pg_temp.fixture(12), 'Unpublished course lesson', 1, 'published')
on conflict (id) do nothing;
insert into public.cohorts (id, offering_id, course_id, name, status, starts_at) values
  (pg_temp.fixture(51), pg_temp.fixture(20), pg_temp.fixture(11), 'Cohort A', 'published', now() - interval '7 days'),
  (pg_temp.fixture(52), pg_temp.fixture(20), pg_temp.fixture(11), 'Cohort B', 'published', now() - interval '7 days')
on conflict (id) do nothing;
insert into public.cohort_instructors (cohort_id, instructor_id)
values (pg_temp.fixture(51), pg_temp.fixture(3)) on conflict do nothing;
insert into public.cohort_lesson_releases (cohort_id, lesson_id, course_id, releases_at) values
  (pg_temp.fixture(51), pg_temp.fixture(41), pg_temp.fixture(11), now() - interval '1 day'),
  (pg_temp.fixture(51), pg_temp.fixture(42), pg_temp.fixture(11), now() + interval '30 days'),
  (pg_temp.fixture(52), pg_temp.fixture(42), pg_temp.fixture(11), now() - interval '1 day')
on conflict do nothing;
insert into public.cohort_schedule_items (id, cohort_id, title, status, starts_at) values
  (pg_temp.fixture(53), pg_temp.fixture(51), 'Cohort A workshop', 'published', now() - interval '1 day'),
  (pg_temp.fixture(54), pg_temp.fixture(52), 'Cohort B workshop', 'published', now() + interval '1 day')
on conflict (id) do nothing;
insert into public.live_classes (id, schedule_item_id, cohort_id)
values (pg_temp.fixture(55), pg_temp.fixture(53), pg_temp.fixture(51)) on conflict (id) do nothing;
insert into public.video_assets (id, provider, provider_asset_id, status)
values (pg_temp.fixture(56), 'bunny', 'local-synthetic-asset', 'ready') on conflict (id) do nothing;
insert into public.zoom_recordings (id, live_class_id, video_asset_id, zoom_recording_id, status, released_at)
values (pg_temp.fixture(57), pg_temp.fixture(55), pg_temp.fixture(56), 'local-synthetic-recording', 'ready', now())
on conflict (id) do nothing;
insert into public.learning_resources (id, lesson_id, title, object_key, status) values
  (pg_temp.fixture(58), pg_temp.fixture(41), 'Development PDF', 'fixtures/ownership.pdf', 'published'),
  (pg_temp.fixture(59), pg_temp.fixture(42), 'Later PDF', 'fixtures/later.pdf', 'published')
on conflict (id) do nothing;

insert into public.orders (id, student_id, offering_id, price_id, currency, total_minor, status)
values (pg_temp.fixture(60), pg_temp.fixture(6), pg_temp.fixture(20), pg_temp.fixture(22), 'GBP', 25000, 'confirmed')
on conflict (id) do nothing;
insert into public.payments (id, order_id, provider, provider_payment_id, currency, amount_minor, status, settled_at)
values (pg_temp.fixture(61), pg_temp.fixture(60), 'stripe', 'local-synthetic-payment', 'GBP', 25000, 'succeeded', now())
on conflict (id) do nothing;
insert into public.enrolments (id, student_id, offering_id, course_id, mode, cohort_id, order_id, status, approved_at, approved_by) values
  (pg_temp.fixture(71), pg_temp.fixture(4), pg_temp.fixture(20), pg_temp.fixture(11), 'instructor_led', pg_temp.fixture(51), null, 'approved', now(), pg_temp.fixture(2)),
  (pg_temp.fixture(72), pg_temp.fixture(5), pg_temp.fixture(20), pg_temp.fixture(11), 'instructor_led', pg_temp.fixture(52), null, 'approved', now(), pg_temp.fixture(2)),
  (pg_temp.fixture(73), pg_temp.fixture(6), pg_temp.fixture(20), pg_temp.fixture(11), 'instructor_led', pg_temp.fixture(51), pg_temp.fixture(60), 'pending', null, null),
  (pg_temp.fixture(74), pg_temp.fixture(7), pg_temp.fixture(21), pg_temp.fixture(11), 'self_paced', null, null, 'approved', now(), null)
on conflict (id) do nothing;
insert into public.access_entitlements (enrolment_id, status, starts_at)
select pg_temp.fixture(n), 'active', now() - interval '1 minute'
from (values (71), (72), (74)) fixtures(n)
on conflict do nothing;

insert into public.assessments (id, course_id, lesson_id, title, status)
values (pg_temp.fixture(81), pg_temp.fixture(11), pg_temp.fixture(41), 'Ownership quiz', 'published')
on conflict (id) do nothing;
insert into public.quiz_questions (id, assessment_id, position, prompt)
values (pg_temp.fixture(82), pg_temp.fixture(81), 1, 'Who owns the business definition?')
on conflict (id) do nothing;
insert into public.quiz_options (id, question_id, position, label) values
  (pg_temp.fixture(83), pg_temp.fixture(82), 1, 'The business owner'),
  (pg_temp.fixture(84), pg_temp.fixture(82), 2, 'Any database user')
on conflict (id) do nothing;
insert into public.quiz_answer_keys values (pg_temp.fixture(82), pg_temp.fixture(83)) on conflict do nothing;
insert into public.quiz_attempts (id, assessment_id, enrolment_id, course_id, attempt_number, status, submitted_at)
values (pg_temp.fixture(85), pg_temp.fixture(81), pg_temp.fixture(71), pg_temp.fixture(11), 1, 'submitted', now())
on conflict (id) do nothing;
insert into public.grades (id, quiz_attempt_id, score_percent, feedback)
values (pg_temp.fixture(86), pg_temp.fixture(85), 100, 'Unpublished local feedback')
on conflict (id) do nothing;
insert into public.assignments (id, course_id, lesson_id, title, instructions, status)
values (pg_temp.fixture(87), pg_temp.fixture(11), pg_temp.fixture(41), 'Ownership exercise', 'Draft a responsibility matrix.', 'published')
on conflict (id) do nothing;
insert into public.assignment_submissions (id, assignment_id, enrolment_id, course_id, attempt_number)
values (pg_temp.fixture(88), pg_temp.fixture(87), pg_temp.fixture(71), pg_temp.fixture(11), 1)
on conflict (id) do nothing;
insert into public.submission_files (id, submission_id, object_key, original_name, cleared_for_download) values
  (pg_temp.fixture(89), pg_temp.fixture(88), 'fixtures/cleared.pdf', 'cleared.pdf', true),
  (pg_temp.fixture(90), pg_temp.fixture(88), 'fixtures/quarantine.pdf', 'quarantine.pdf', false)
on conflict (id) do nothing;
insert into public.announcements (id, cohort_id, title, body, status, publishes_at)
values (pg_temp.fixture(91), pg_temp.fixture(51), 'Cohort notice', 'Development announcement', 'published', now())
on conflict (id) do nothing;
insert into public.notifications (id, recipient_id, kind, message)
values (pg_temp.fixture(92), pg_temp.fixture(4), 'local_fixture', 'Development notice')
on conflict (id) do nothing;
insert into public.platform_settings (key, value) values ('learning.default_locale', '"en-GB"')
on conflict do nothing;

drop function pg_temp.fixture(integer);
commit;
