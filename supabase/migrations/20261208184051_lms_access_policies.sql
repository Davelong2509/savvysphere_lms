begin;

-- Keep RLS helpers outside the Data API schema and derive the actor from the verified JWT subject.
create function lms_private.has_permission(permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles u join public.role_permissions r using (role_code)
    where u.user_id = (select auth.uid()) and r.permission_code = permission
  )
$$;

create function lms_private.teaches_cohort(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select lms_private.has_permission('cohort.teach') and exists (
    select 1 from public.cohort_instructors i
    where i.instructor_id = (select auth.uid()) and i.cohort_id = target
  )
$$;

create function lms_private.teaches_course(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select lms_private.has_permission('cohort.teach') and exists (
    select 1 from public.cohort_instructors i join public.cohorts c on c.id = i.cohort_id
    where i.instructor_id = (select auth.uid()) and c.course_id = target
  )
$$;

create function lms_private.record_enrolment_approval() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    select o.manual_approval_required into strict new.manual_approval_required
    from public.offerings o where o.id = new.offering_id;
  elsif (new.student_id, new.offering_id, new.cohort_id, new.order_id, new.manual_approval_required)
      is distinct from
        (old.student_id, old.offering_id, old.cohort_id, old.order_id, old.manual_approval_required) then
    raise exception 'Enrolment identity and approval requirement are immutable' using errcode = '23514';
  end if;

  if new.status = 'approved' and new.manual_approval_required
    and (tg_op = 'INSERT' or old.status <> 'approved' or new.approved_by is distinct from old.approved_by) then
    if new.approved_by is null or new.approved_by = new.student_id or not exists (
      select 1 from public.user_roles u join public.role_permissions r using (role_code)
      where u.user_id = new.approved_by and r.permission_code = 'enrolment.manage'
    ) then
      raise exception 'Manual enrolment approval requires an authorised staff approver' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;
create trigger enforce_enrolment_approval before insert or update on public.enrolments
for each row execute function lms_private.record_enrolment_approval();

-- Security-definer context centralises the access predicate without recursive RLS on enrolments.
create function lms_private.active_enrolments()
returns table (enrolment_id uuid, course_id uuid, cohort_id uuid, mode public.learning_mode)
language sql stable security definer set search_path = '' as $$
  select e.id, e.course_id, e.cohort_id, e.mode
  from public.enrolments e
  join public.access_entitlements a on a.enrolment_id = e.id
  join public.offerings o on o.id = e.offering_id
  join public.courses c on c.id = e.course_id
  left join public.cohorts h on h.id = e.cohort_id
  where e.student_id = (select auth.uid()) and lms_private.has_permission('learning.participate')
    and e.status = 'approved' and e.approved_at <= now() and a.status = 'active'
    and a.starts_at <= now() and (a.expires_at is null or a.expires_at > now())
    and o.status = 'published' and c.status = 'published'
    and (e.cohort_id is null or h.status = 'published')
$$;

create function lms_private.is_active_cohort(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from lms_private.active_enrolments() e where e.cohort_id = target)
$$;

create function lms_private.can_read_enrolment(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.enrolments e where e.id = target and
    (e.student_id = (select auth.uid()) or lms_private.teaches_cohort(e.cohort_id)
      or lms_private.has_permission('enrolment.manage')))
$$;

create function lms_private.can_read_work(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.enrolments e where e.id = target and
    (e.student_id = (select auth.uid()) or lms_private.teaches_cohort(e.cohort_id)
      or lms_private.has_permission('catalogue.manage')))
$$;

create function lms_private.can_review_work(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.enrolments e where e.id = target and
    (lms_private.teaches_cohort(e.cohort_id) or lms_private.has_permission('catalogue.manage'))
  )
$$;

create function lms_private.can_read_lesson(target uuid, scoped_enrolment uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l join public.modules m on m.id = l.module_id
    where l.id = target and (
      (scoped_enrolment is null and
        (lms_private.has_permission('catalogue.manage') or lms_private.teaches_course(l.course_id)))
      or (l.status = 'published' and m.status = 'published' and exists (
        select 1 from lms_private.active_enrolments() e
        where e.course_id = l.course_id
          and (scoped_enrolment is null or e.enrolment_id = scoped_enrolment)
          and (e.mode = 'self_paced' or exists (
            select 1 from public.cohort_lesson_releases r
            where r.cohort_id = e.cohort_id and r.lesson_id = l.id and r.releases_at <= now()
          ))
      ))
    )
  )
$$;

create function lms_private.can_read_learning_item(target_lesson uuid, state public.publication_state)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l where l.id = target_lesson and (
      lms_private.has_permission('catalogue.manage') or lms_private.teaches_course(l.course_id)
      or (state = 'published' and lms_private.can_read_lesson(l.id))
    )
  )
$$;

create function lms_private.can_read_assessment(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assessments a
    where a.id = target and lms_private.can_read_learning_item(a.lesson_id, a.status)
  )
$$;

create function lms_private.can_read_schedule(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.cohort_schedule_items s where s.id = target and (
      lms_private.has_permission('catalogue.manage') or lms_private.teaches_cohort(s.cohort_id)
      or (s.status = 'published' and lms_private.is_active_cohort(s.cohort_id))
    )
  )
$$;

create function lms_private.can_download_object(bucket text, object_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case bucket
    when 'lms-learning-resources' then exists (
      select 1 from public.learning_resources r where r.object_key = can_download_object.object_key
      and lms_private.can_read_learning_item(r.lesson_id, r.status)
    )
    when 'lms-assignment-submissions' then exists (
      select 1 from public.submission_files f
      join public.assignment_submissions s on s.id = f.submission_id
      where f.object_key = can_download_object.object_key and f.cleared_for_download
        and lms_private.can_read_work(s.enrolment_id)
    )
    else false
  end
$$;

revoke all on all functions in schema lms_private from public, anon, authenticated;
grant execute on function
  lms_private.has_permission(text), lms_private.teaches_cohort(uuid), lms_private.teaches_course(uuid),
  lms_private.active_enrolments(), lms_private.is_active_cohort(uuid),
  lms_private.can_read_enrolment(uuid), lms_private.can_read_work(uuid),
  lms_private.can_review_work(uuid), lms_private.can_read_lesson(uuid, uuid),
  lms_private.can_read_learning_item(uuid, public.publication_state), lms_private.can_read_assessment(uuid),
  lms_private.can_read_schedule(uuid), lms_private.can_download_object(text, text)
to authenticated;

grant select on public.profiles, public.roles, public.permissions, public.role_permissions, public.user_roles,
  public.programmes, public.courses, public.programme_courses, public.offerings, public.modules, public.lessons,
  public.cohorts, public.cohort_instructors, public.cohort_schedule_items, public.cohort_lesson_releases,
  public.orders, public.enrolments, public.access_entitlements, public.lesson_videos, public.live_classes,
  public.learning_resources, public.student_progress, public.assessments, public.quiz_questions,
  public.quiz_options, public.quiz_attempts, public.quiz_responses, public.assignments,
  public.cohort_assignment_deadlines, public.assignment_submissions, public.submission_files, public.grades,
  public.certificates, public.notifications, public.announcements, public.audit_logs,
  public.email_delivery_logs, public.platform_settings to authenticated;

grant select (id, offering_id, currency, amount_minor, active, created_at) on public.course_prices to authenticated;
grant select (id, order_id, currency, amount_minor, status, settled_at, created_at, updated_at)
  on public.payments to authenticated;
grant select (id, live_class_id, video_asset_id, status, released_at, created_at, updated_at)
  on public.zoom_recordings to authenticated;
grant update (display_name, time_zone) on public.profiles to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert (enrolment_id, lesson_id, course_id, position_seconds), update (position_seconds)
  on public.student_progress to authenticated;

create policy profile_read on public.profiles for select to authenticated using (
  id = (select auth.uid()) or (select lms_private.has_permission('identity.read'))
  or exists (
    select 1 from public.enrolments e where e.student_id = profiles.id
      and lms_private.teaches_cohort(e.cohort_id)
  )
);
create policy profile_edit on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy roles_read on public.roles for select to authenticated using (
  (select lms_private.has_permission('identity.roles'))
  or exists (select 1 from public.user_roles u where u.role_code = roles.code and u.user_id = (select auth.uid()))
);
create policy permissions_read on public.permissions for select to authenticated
using ((select lms_private.has_permission('identity.roles')));
create policy role_permissions_read on public.role_permissions for select to authenticated
using ((select lms_private.has_permission('identity.roles')));
create policy user_roles_read on public.user_roles for select to authenticated
using (user_id = (select auth.uid()) or (select lms_private.has_permission('identity.roles')));

create policy programmes_read on public.programmes for select to authenticated
using (status = 'published' or (select lms_private.has_permission('catalogue.manage')));
create policy courses_read on public.courses for select to authenticated
using (status = 'published' or (select lms_private.has_permission('catalogue.manage')) or lms_private.teaches_course(id));
create policy programme_courses_read on public.programme_courses for select to authenticated
using (
  exists (select 1 from public.programmes p where p.id = programme_id)
  and exists (select 1 from public.courses c where c.id = course_id)
);
create policy offerings_read on public.offerings for select to authenticated
using (
  (status = 'published' and exists (select 1 from public.courses c where c.id = course_id and c.status = 'published'))
  or (select lms_private.has_permission('catalogue.manage')) or lms_private.teaches_course(course_id)
);
create policy prices_read on public.course_prices for select to authenticated
using (
  (active and exists (
      select 1 from public.offerings o join public.courses c on c.id = o.course_id
      where o.id = offering_id and o.status = 'published' and c.status = 'published'
    ))
  or (select lms_private.has_permission('catalogue.manage')) or (select lms_private.has_permission('billing.read'))
);
create policy modules_read on public.modules for select to authenticated
using (
  (status = 'published' and exists (select 1 from lms_private.active_enrolments() e where e.course_id = modules.course_id))
  or (select lms_private.has_permission('catalogue.manage')) or lms_private.teaches_course(course_id)
);
create policy lessons_read on public.lessons for select to authenticated using (lms_private.can_read_lesson(id));

create policy cohorts_read on public.cohorts for select to authenticated
using (
  (select lms_private.has_permission('catalogue.manage')) or lms_private.teaches_cohort(id) or lms_private.is_active_cohort(id)
);
create policy instructors_read on public.cohort_instructors for select to authenticated
using ((select lms_private.has_permission('catalogue.manage')) or lms_private.teaches_cohort(cohort_id));
create policy schedule_read on public.cohort_schedule_items for select to authenticated using (lms_private.can_read_schedule(id));
create policy releases_read on public.cohort_lesson_releases for select to authenticated using (
  (select lms_private.has_permission('catalogue.manage')) or lms_private.teaches_cohort(cohort_id)
  or (lms_private.is_active_cohort(cohort_id) and releases_at <= now()
    and exists (select 1 from public.lessons l where l.id = lesson_id and l.status = 'published'))
);

create policy orders_read on public.orders for select to authenticated
using (student_id = (select auth.uid()) or (select lms_private.has_permission('billing.read')));
create policy payments_read on public.payments for select to authenticated
using (exists (select 1 from public.orders o where o.id = order_id));
create policy enrolments_read on public.enrolments for select to authenticated using (lms_private.can_read_enrolment(id));
create policy entitlements_read on public.access_entitlements for select to authenticated
using (lms_private.can_read_enrolment(enrolment_id));

create policy lesson_videos_read on public.lesson_videos for select to authenticated
using (lms_private.can_read_lesson(lesson_id));
create policy classes_read on public.live_classes for select to authenticated
using (lms_private.can_read_schedule(schedule_item_id));
create policy recordings_read on public.zoom_recordings for select to authenticated using (
  (select lms_private.has_permission('catalogue.manage'))
  or exists (
    select 1 from public.live_classes c where c.id = live_class_id and
    (lms_private.teaches_cohort(c.cohort_id) or (status = 'ready' and released_at <= now()))
  )
);
create policy resources_read on public.learning_resources for select to authenticated
using (lms_private.can_read_learning_item(lesson_id, status));

create policy progress_read on public.student_progress for select to authenticated
using (lms_private.can_read_work(enrolment_id));
create policy progress_record on public.student_progress for insert to authenticated
with check (lms_private.can_read_lesson(lesson_id, enrolment_id));
create policy progress_resume on public.student_progress for update to authenticated
using (lms_private.can_read_lesson(lesson_id, enrolment_id))
with check (lms_private.can_read_lesson(lesson_id, enrolment_id));
create policy assessments_read on public.assessments for select to authenticated
using (lms_private.can_read_learning_item(lesson_id, status));
create policy questions_read on public.quiz_questions for select to authenticated
using (lms_private.can_read_assessment(assessment_id));
create policy options_read on public.quiz_options for select to authenticated
using (exists (select 1 from public.quiz_questions q where q.id = question_id));
create policy attempts_read on public.quiz_attempts for select to authenticated
using (lms_private.can_read_work(enrolment_id));
create policy responses_read on public.quiz_responses for select to authenticated
using (exists (select 1 from public.quiz_attempts a where a.id = attempt_id));
create policy assignments_read on public.assignments for select to authenticated
using (lms_private.can_read_learning_item(lesson_id, status));
create policy deadlines_read on public.cohort_assignment_deadlines for select to authenticated using (
  (select lms_private.has_permission('catalogue.manage')) or lms_private.teaches_cohort(cohort_id)
  or exists (
    select 1 from public.assignments a
    join lms_private.active_enrolments() e on e.cohort_id = cohort_assignment_deadlines.cohort_id
    where a.id = assignment_id and a.status = 'published'
      and lms_private.can_read_lesson(a.lesson_id, e.enrolment_id)
  )
);
create policy submissions_read on public.assignment_submissions for select to authenticated
using (lms_private.can_read_work(enrolment_id));
create policy submission_files_read on public.submission_files for select to authenticated
using (exists (select 1 from public.assignment_submissions s where s.id = submission_id));
create policy grades_read on public.grades for select to authenticated using (
  exists (select 1 from public.quiz_attempts a where a.id = quiz_attempt_id
    and (lms_private.can_review_work(a.enrolment_id) or published_at <= now()))
  or exists (select 1 from public.assignment_submissions s where s.id = submission_id
    and (lms_private.can_review_work(s.enrolment_id) or published_at <= now()))
);
create policy certificates_read on public.certificates for select to authenticated
using (lms_private.can_read_enrolment(enrolment_id));

create policy notifications_read on public.notifications for select to authenticated using (recipient_id = (select auth.uid()));
create policy notifications_acknowledge on public.notifications for update to authenticated
using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));
create policy announcements_read on public.announcements for select to authenticated using (
  (select lms_private.has_permission('communications.manage')) or lms_private.teaches_cohort(cohort_id)
  or (status = 'published' and publishes_at <= now() and (cohort_id is null or lms_private.is_active_cohort(cohort_id)))
);
create policy email_delivery_read on public.email_delivery_logs for select to authenticated
using ((select lms_private.has_permission('communications.manage')));
create policy audit_read on public.audit_logs for select to authenticated
using ((select lms_private.has_permission('audit.read')));
create policy settings_read on public.platform_settings for select to authenticated
using ((select lms_private.has_permission('settings.manage')));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('lms-learning-resources', 'lms-learning-resources', false, 26214400,
    array['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('lms-assignment-submissions', 'lms-assignment-submissions', false, 26214400,
    array['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);

-- Restrictive policies fence these buckets off from any broader Storage rules in the same project.
create policy lms_object_read on storage.objects for select to authenticated
using (bucket_id in ('lms-learning-resources', 'lms-assignment-submissions')
  and lms_private.can_download_object(bucket_id, name));
create policy lms_object_read_boundary on storage.objects as restrictive for select to authenticated
using (bucket_id not in ('lms-learning-resources', 'lms-assignment-submissions')
  or lms_private.can_download_object(bucket_id, name));
create policy lms_anonymous_object_boundary on storage.objects as restrictive for all to anon
using (bucket_id not in ('lms-learning-resources', 'lms-assignment-submissions'))
with check (bucket_id not in ('lms-learning-resources', 'lms-assignment-submissions'));
create policy lms_object_insert_boundary on storage.objects as restrictive for insert to authenticated
with check (bucket_id not in ('lms-learning-resources', 'lms-assignment-submissions'));
create policy lms_object_update_boundary on storage.objects as restrictive for update to authenticated
using (bucket_id not in ('lms-learning-resources', 'lms-assignment-submissions'))
with check (bucket_id not in ('lms-learning-resources', 'lms-assignment-submissions'));
create policy lms_object_delete_boundary on storage.objects as restrictive for delete to authenticated
using (bucket_id not in ('lms-learning-resources', 'lms-assignment-submissions'));

create policy lms_bucket_insert_boundary on storage.buckets as restrictive for insert to anon, authenticated
with check (id not in ('lms-learning-resources', 'lms-assignment-submissions'));
create policy lms_bucket_update_boundary on storage.buckets as restrictive for update to anon, authenticated
using (id not in ('lms-learning-resources', 'lms-assignment-submissions'))
with check (id not in ('lms-learning-resources', 'lms-assignment-submissions'));
create policy lms_bucket_delete_boundary on storage.buckets as restrictive for delete to anon, authenticated
using (id not in ('lms-learning-resources', 'lms-assignment-submissions'));

commit;
