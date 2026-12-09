begin;

create schema lms_private;
revoke all on schema lms_private from public, anon, authenticated;
grant usage on schema lms_private to authenticated;

create type public.publication_state as enum ('draft', 'published', 'archived');
create type public.learning_mode as enum ('self_paced', 'instructor_led');
create type public.enrolment_state as enum ('pending', 'approved', 'rejected', 'withdrawn');
create type public.entitlement_state as enum ('active', 'suspended', 'revoked');
create type public.payment_state as enum ('pending', 'processing', 'succeeded', 'failed', 'refunded', 'disputed');
create type public.order_state as enum ('open', 'confirmed', 'cancelled');
create type public.work_state as enum ('draft', 'submitted', 'graded');
create type public.delivery_state as enum ('queued', 'sent', 'delivered', 'failed', 'bounced');
create type public.media_state as enum ('pending', 'processing', 'ready', 'failed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 120),
  time_zone text not null default 'Europe/London',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.roles (
  code text primary key check (code ~ '^[a-z][a-z0-9_]*$'),
  name text not null unique,
  created_at timestamptz not null default now()
);
create table public.permissions (
  code text primary key check (code ~ '^[a-z]+(\.[a-z_]+)+$'),
  description text not null
);
create table public.role_permissions (
  role_code text not null references public.roles(code) on delete cascade,
  permission_code text not null references public.permissions(code) on delete cascade,
  primary key (role_code, permission_code)
);
create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_code text not null references public.roles(code),
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role_code)
);

insert into public.roles (code, name) values
  ('super_admin', 'Super Administrator'), ('admin', 'Administrator'),
  ('instructor', 'Instructor'), ('student', 'Student');
insert into public.permissions (code, description) values
  ('identity.read', 'Read Academy profiles'), ('identity.roles', 'Manage role assignments'),
  ('catalogue.manage', 'Manage all catalogue and teaching records'),
  ('learning.participate', 'Access learning through enrolment'),
  ('cohort.teach', 'Access assigned cohorts and their learners'),
  ('enrolment.manage', 'Manage invitations and enrolments'),
  ('billing.read', 'Read orders and payment summaries'),
  ('settings.manage', 'Manage platform settings'),
  ('audit.read', 'Read operational audit records'),
  ('communications.manage', 'Manage announcements and email delivery');
insert into public.role_permissions select 'super_admin', code from public.permissions;
insert into public.role_permissions values
  ('admin', 'identity.read'), ('admin', 'catalogue.manage'),
  ('admin', 'enrolment.manage'), ('admin', 'billing.read'),
  ('admin', 'communications.manage'), ('instructor', 'cohort.teach'),
  ('student', 'learning.participate');

create function lms_private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_roles (user_id, role_code) values (new.id, 'student');
  return new;
end;
$$;
create trigger lms_create_profile after insert on auth.users
for each row execute function lms_private.create_profile();

insert into public.profiles (id) select id from auth.users on conflict do nothing;
insert into public.user_roles (user_id, role_code) select id, 'student' from public.profiles
on conflict do nothing;

create table public.programmes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (btrim(title) <> ''),
  summary text not null default '',
  status public.publication_state not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (btrim(title) <> ''),
  summary text not null default '',
  status public.publication_state not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.programme_courses (
  programme_id uuid not null references public.programmes(id) on delete cascade,
  course_id uuid not null references public.courses(id),
  position integer not null check (position > 0),
  primary key (programme_id, course_id),
  unique (programme_id, position)
);
create table public.offerings (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id),
  mode public.learning_mode not null,
  status public.publication_state not null default 'draft',
  manual_approval_required boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, course_id, mode)
);
create table public.course_prices (
  id uuid primary key default gen_random_uuid(),
  offering_id uuid not null references public.offerings(id),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  amount_minor bigint not null check (amount_minor between 0 and 9007199254740991),
  active boolean not null default true,
  provider_price_id text unique,
  created_at timestamptz not null default now(),
  unique (id, offering_id, currency)
);
create unique index course_prices_active_currency on public.course_prices (offering_id, currency) where active;
create table public.modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id),
  title text not null check (btrim(title) <> ''),
  position integer not null check (position > 0),
  status public.publication_state not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, course_id),
  unique (course_id, position)
);
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null,
  course_id uuid not null,
  title text not null check (btrim(title) <> ''),
  body text not null default '',
  position integer not null check (position > 0),
  status public.publication_state not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (module_id, course_id) references public.modules(id, course_id),
  unique (id, course_id),
  unique (module_id, position)
);
create table public.cohorts (
  id uuid primary key default gen_random_uuid(),
  offering_id uuid not null,
  course_id uuid not null,
  mode public.learning_mode generated always as ('instructor_led'::public.learning_mode) stored,
  name text not null check (btrim(name) <> ''),
  status public.publication_state not null default 'draft',
  time_zone text not null default 'Europe/London',
  starts_at timestamptz not null,
  ends_at timestamptz check (ends_at > starts_at),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (offering_id, course_id, mode) references public.offerings(id, course_id, mode),
  unique (id, course_id),
  unique (id, offering_id, course_id)
);
create table public.cohort_instructors (
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  instructor_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (cohort_id, instructor_id)
);
create table public.cohort_schedule_items (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  title text not null,
  kind text not null default 'session' check (kind in ('session', 'milestone', 'workshop')),
  starts_at timestamptz not null,
  ends_at timestamptz check (ends_at > starts_at),
  status public.publication_state not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, cohort_id)
);
create table public.cohort_lesson_releases (
  cohort_id uuid not null,
  lesson_id uuid not null,
  course_id uuid not null,
  releases_at timestamptz not null,
  created_at timestamptz not null default now(),
  foreign key (cohort_id, course_id) references public.cohorts(id, course_id) on delete cascade,
  foreign key (lesson_id, course_id) references public.lessons(id, course_id) on delete cascade,
  primary key (cohort_id, lesson_id)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  reference uuid not null unique default gen_random_uuid(),
  student_id uuid not null references public.profiles(id),
  offering_id uuid not null references public.offerings(id),
  price_id uuid not null,
  currency text not null,
  total_minor bigint not null check (total_minor between 0 and 9007199254740991),
  status public.order_state not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (price_id, offering_id, currency) references public.course_prices(id, offering_id, currency),
  unique (id, currency),
  unique (id, student_id, offering_id)
);
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  provider text not null,
  provider_payment_id text not null,
  currency text not null,
  amount_minor bigint not null check (amount_minor between 0 and 9007199254740991),
  status public.payment_state not null default 'pending',
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (order_id, currency) references public.orders(id, currency),
  unique (provider, provider_payment_id),
  unique (id, provider),
  check (status <> 'succeeded' or settled_at is not null)
);
create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid,
  provider text not null,
  provider_event_id text not null,
  event_type text not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  processing_error_code text,
  foreign key (payment_id, provider) references public.payments(id, provider),
  unique (provider, provider_event_id)
);
create table public.enrolments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id),
  offering_id uuid not null,
  course_id uuid not null,
  mode public.learning_mode not null,
  cohort_id uuid,
  order_id uuid,
  status public.enrolment_state not null default 'pending',
  manual_approval_required boolean not null default true,
  approved_at timestamptz,
  approved_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (offering_id, course_id, mode) references public.offerings(id, course_id, mode),
  foreign key (cohort_id, offering_id, course_id) references public.cohorts(id, offering_id, course_id),
  foreign key (order_id, student_id, offering_id) references public.orders(id, student_id, offering_id),
  unique (id, course_id),
  check ((mode = 'instructor_led') = (cohort_id is not null)),
  check (status <> 'approved' or
    (approved_at is not null and (not manual_approval_required or approved_by is not null)))
);
create unique index enrolments_live_scope on public.enrolments (student_id, offering_id, cohort_id)
  nulls not distinct where status in ('pending', 'approved');
create table public.access_entitlements (
  enrolment_id uuid primary key references public.enrolments(id),
  status public.entitlement_state not null default 'suspended',
  starts_at timestamptz not null default now(),
  expires_at timestamptz check (expires_at > starts_at),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  enrolment_id uuid not null references public.enrolments(id),
  token_digest text not null unique check (token_digest ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at),
  check (accepted_at is null or (accepted_at >= created_at and accepted_at <= expires_at)),
  check (accepted_at is null or revoked_at is null)
);

create table public.video_assets (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_asset_id text not null,
  status public.media_state not null default 'pending',
  duration_seconds integer check (duration_seconds > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_asset_id)
);
create table public.lesson_videos (
  lesson_id uuid not null references public.lessons(id),
  video_asset_id uuid not null references public.video_assets(id),
  position integer not null check (position > 0),
  primary key (lesson_id, video_asset_id),
  unique (lesson_id, position)
);
create table public.live_classes (
  id uuid primary key default gen_random_uuid(),
  schedule_item_id uuid not null unique,
  cohort_id uuid not null,
  created_at timestamptz not null default now(),
  foreign key (schedule_item_id, cohort_id) references public.cohort_schedule_items(id, cohort_id)
);
create table public.live_class_connections (
  live_class_id uuid primary key references public.live_classes(id) on delete cascade,
  zoom_meeting_id text not null unique
);
create table public.zoom_recordings (
  id uuid primary key default gen_random_uuid(),
  live_class_id uuid not null references public.live_classes(id),
  video_asset_id uuid unique references public.video_assets(id),
  zoom_recording_id text not null unique,
  status public.media_state not null default 'pending',
  released_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (released_at is null or (status = 'ready' and video_asset_id is not null))
);
create table public.learning_resources (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id),
  title text not null check (btrim(title) <> ''),
  object_key text not null unique check (btrim(object_key) <> ''),
  status public.publication_state not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.student_progress (
  enrolment_id uuid not null,
  lesson_id uuid not null,
  course_id uuid not null,
  position_seconds integer not null default 0 check (position_seconds >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (enrolment_id, course_id) references public.enrolments(id, course_id),
  foreign key (lesson_id, course_id) references public.lessons(id, course_id),
  primary key (enrolment_id, lesson_id)
);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id),
  lesson_id uuid not null,
  title text not null,
  status public.publication_state not null default 'draft',
  pass_percent smallint not null default 70 check (pass_percent between 0 and 100),
  max_attempts smallint check (max_attempts > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (lesson_id, course_id) references public.lessons(id, course_id),
  unique (id, course_id)
);
create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id),
  position integer not null check (position > 0),
  prompt text not null,
  points integer not null default 1 check (points > 0),
  unique (assessment_id, position),
  unique (id, assessment_id)
);
create table public.quiz_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.quiz_questions(id),
  position integer not null check (position > 0),
  label text not null,
  unique (question_id, position),
  unique (id, question_id)
);
create table public.quiz_answer_keys (
  question_id uuid not null,
  option_id uuid not null,
  foreign key (option_id, question_id) references public.quiz_options(id, question_id) on delete cascade,
  primary key (question_id, option_id)
);
create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null,
  enrolment_id uuid not null,
  course_id uuid not null,
  attempt_number integer not null check (attempt_number > 0),
  status public.work_state not null default 'draft',
  started_at timestamptz not null default now(),
  submitted_at timestamptz check (submitted_at >= started_at),
  foreign key (assessment_id, course_id) references public.assessments(id, course_id),
  foreign key (enrolment_id, course_id) references public.enrolments(id, course_id),
  unique (assessment_id, enrolment_id, attempt_number),
  unique (id, assessment_id),
  check (status = 'draft' or submitted_at is not null)
);
create table public.quiz_responses (
  attempt_id uuid not null,
  assessment_id uuid not null,
  question_id uuid not null,
  option_id uuid not null,
  foreign key (attempt_id, assessment_id) references public.quiz_attempts(id, assessment_id),
  foreign key (question_id, assessment_id) references public.quiz_questions(id, assessment_id),
  foreign key (option_id, question_id) references public.quiz_options(id, question_id),
  primary key (attempt_id, question_id, option_id)
);
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id),
  lesson_id uuid not null,
  title text not null,
  instructions text not null,
  status public.publication_state not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (lesson_id, course_id) references public.lessons(id, course_id),
  unique (id, course_id)
);
create table public.cohort_assignment_deadlines (
  cohort_id uuid not null,
  assignment_id uuid not null,
  course_id uuid not null,
  due_at timestamptz not null,
  foreign key (cohort_id, course_id) references public.cohorts(id, course_id),
  foreign key (assignment_id, course_id) references public.assignments(id, course_id),
  primary key (cohort_id, assignment_id)
);
create table public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null,
  enrolment_id uuid not null,
  course_id uuid not null,
  attempt_number integer not null check (attempt_number > 0),
  status public.work_state not null default 'draft',
  notes text not null default '',
  created_at timestamptz not null default now(),
  submitted_at timestamptz check (submitted_at >= created_at),
  updated_at timestamptz not null default now(),
  foreign key (assignment_id, course_id) references public.assignments(id, course_id),
  foreign key (enrolment_id, course_id) references public.enrolments(id, course_id),
  unique (assignment_id, enrolment_id, attempt_number),
  check (status = 'draft' or submitted_at is not null)
);
create table public.submission_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.assignment_submissions(id),
  object_key text not null unique check (btrim(object_key) <> ''),
  original_name text not null,
  cleared_for_download boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.grades (
  id uuid primary key default gen_random_uuid(),
  quiz_attempt_id uuid unique references public.quiz_attempts(id),
  submission_id uuid unique references public.assignment_submissions(id),
  graded_by uuid references public.profiles(id),
  score_percent numeric(5,2) not null check (score_percent between 0 and 100),
  feedback text not null default '',
  graded_at timestamptz not null default now(),
  published_at timestamptz,
  check (num_nonnulls(quiz_attempt_id, submission_id) = 1),
  check (published_at is null or published_at >= graded_at)
);
create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  enrolment_id uuid not null references public.enrolments(id),
  verification_code uuid not null unique default gen_random_uuid(),
  recipient_name text not null,
  course_title text not null,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz check (revoked_at >= issued_at)
);
create unique index certificates_current on public.certificates (enrolment_id) where revoked_at is null;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.email_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid references public.notifications(id) on delete set null,
  recipient_id uuid references public.profiles(id) on delete set null,
  template text not null,
  idempotency_key text not null unique,
  provider_message_id text unique,
  status public.delivery_state not null default 'queued',
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid references public.cohorts(id),
  author_id uuid references public.profiles(id) on delete set null,
  title text not null,
  body text not null,
  status public.publication_state not null default 'draft',
  publishes_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or publishes_at is not null)
);
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  created_at timestamptz not null default now()
);
create table public.platform_settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_.]*$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create index programme_courses_course on public.programme_courses (course_id);
create index offerings_course on public.offerings (course_id);
create index lessons_course on public.lessons (course_id);
create index cohorts_offering on public.cohorts (offering_id);
create index cohort_instructors_instructor on public.cohort_instructors (instructor_id, cohort_id);
create index cohort_schedule_timeline on public.cohort_schedule_items (cohort_id, starts_at);
create index releases_lesson on public.cohort_lesson_releases (lesson_id);
create index orders_student_created on public.orders (student_id, created_at desc);
create index payments_order on public.payments (order_id);
create index payment_events_payment on public.payment_events (payment_id);
create index enrolments_cohort on public.enrolments (cohort_id, student_id);
create index enrolments_student_course on public.enrolments (student_id, course_id);
create unique index enrolments_order on public.enrolments (order_id) where order_id is not null;
create index invitations_enrolment on public.invitations (enrolment_id);
create index recordings_live_class on public.zoom_recordings (live_class_id);
create index resources_lesson on public.learning_resources (lesson_id);
create index assessments_lesson on public.assessments (lesson_id);
create index attempts_enrolment on public.quiz_attempts (enrolment_id);
create index assignments_lesson on public.assignments (lesson_id);
create index submissions_enrolment on public.assignment_submissions (enrolment_id);
create index submission_files_submission on public.submission_files (submission_id);
create index notifications_inbox on public.notifications (recipient_id, created_at desc);
create index announcements_cohort on public.announcements (cohort_id, publishes_at);
create index audit_activity on public.audit_logs (entity_type, entity_id, created_at desc);

create function lms_private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;
create function lms_private.validate_time_zone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone) then
    raise exception 'Unknown time zone' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger validate_profile_time_zone before insert or update of time_zone on public.profiles
for each row execute function lms_private.validate_time_zone();
create trigger validate_cohort_time_zone before insert or update of time_zone on public.cohorts
for each row execute function lms_private.validate_time_zone();

-- Apply the visibility baseline in the same transaction that creates the tables.
do $$
declare table_name text;
begin
  foreach table_name in array array[
    'profiles', 'roles', 'permissions', 'role_permissions', 'user_roles',
    'programmes', 'courses', 'programme_courses', 'offerings', 'course_prices', 'modules', 'lessons',
    'cohorts', 'cohort_instructors', 'cohort_schedule_items', 'cohort_lesson_releases',
    'orders', 'payments', 'payment_events', 'enrolments', 'access_entitlements', 'invitations',
    'video_assets', 'lesson_videos', 'live_classes', 'live_class_connections', 'zoom_recordings',
    'learning_resources', 'student_progress', 'assessments', 'quiz_questions', 'quiz_options',
    'quiz_answer_keys', 'quiz_attempts', 'quiz_responses', 'assignments', 'cohort_assignment_deadlines',
    'assignment_submissions', 'submission_files', 'grades', 'certificates',
    'notifications', 'email_delivery_logs', 'announcements', 'audit_logs', 'platform_settings'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', table_name);
    execute format('grant select, insert, update, delete on public.%I to service_role', table_name);
    if exists (
      select 1 from pg_catalog.pg_attribute
      where attrelid = format('public.%I', table_name)::regclass
        and attname = 'updated_at' and not attisdropped
    ) then
      execute format('create trigger lms_touch_updated_at before update on public.%I for each row execute function lms_private.touch_updated_at()', table_name);
    end if;
  end loop;
end;
$$;
revoke all on sequence public.audit_logs_id_seq from public, anon, authenticated, service_role;
grant usage on sequence public.audit_logs_id_seq to service_role;
revoke update, delete on public.audit_logs from service_role;

revoke all on all functions in schema lms_private from public, anon, authenticated;

commit;
