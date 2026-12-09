begin;

alter table public.profiles add column suspended_at timestamptz;
alter table public.profiles add column suspended_by uuid references public.profiles(id) on delete set null;

create function lms_private.auth_context()
returns table (user_id uuid, role_codes text[], suspended boolean, strong_required boolean, aal2 boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, roles.codes, p.suspended_at is not null,
    roles.codes && array['admin','super_admin']::text[] or exists (
      select 1 from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified'
    ), coalesce(auth.jwt()->>'aal' = 'aal2', false)
  from public.profiles p
  join auth.users u on u.id = p.id
  join auth.sessions s on s.user_id = p.id and s.id = case
    when auth.jwt()->>'session_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then (auth.jwt()->>'session_id')::uuid
  end
  cross join lateral (
    select coalesce(array_agg(r.role_code order by r.role_code), '{}'::text[]) as codes
    from public.user_roles r where r.user_id = p.id
  ) roles
  where p.id = (select auth.uid()) and u.email_confirmed_at is not null
    and not coalesce(u.is_anonymous, false)
    and (s.not_after is null or s.not_after > now())
$$;

create function public.lms_auth_context()
returns table (user_id uuid, role_codes text[], suspended boolean, strong_required boolean, aal2 boolean)
language sql stable security invoker set search_path = '' as $$
  select a.* from lms_private.auth_context() a
$$;

create function lms_private.session_allowed() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from lms_private.auth_context() a
    where not a.suspended and (not a.strong_required or a.aal2)
  )
$$;

revoke all on function public.lms_auth_context(), lms_private.auth_context(), lms_private.session_allowed()
from public, anon, authenticated;
grant execute on function public.lms_auth_context(), lms_private.auth_context(), lms_private.session_allowed()
to authenticated;

-- Existing permissive policies still apply after identity, session, suspension and MFA checks.
do $$
declare entry record;
begin
  for entry in select schemaname, tablename from pg_tables
    where schemaname = 'public' and rowsecurity and tablename in (
      'profiles', 'roles', 'permissions', 'role_permissions', 'user_roles', 'programmes',
      'courses', 'programme_courses', 'offerings', 'course_prices', 'modules', 'lessons',
      'cohorts', 'cohort_instructors', 'cohort_schedule_items', 'cohort_lesson_releases',
      'orders', 'payments', 'enrolments', 'access_entitlements', 'lesson_videos', 'live_classes',
      'zoom_recordings', 'learning_resources', 'student_progress', 'assessments', 'quiz_questions',
      'quiz_options', 'quiz_attempts', 'quiz_responses', 'assignments', 'cohort_assignment_deadlines',
      'assignment_submissions', 'submission_files', 'grades', 'certificates', 'notifications',
      'email_delivery_logs', 'announcements', 'audit_logs', 'platform_settings'
    )
  loop
    execute format('create policy lms_identity_gate on %I.%I as restrictive for all to authenticated using ((select lms_private.session_allowed())) with check ((select lms_private.session_allowed()))',
      entry.schemaname, entry.tablename);
  end loop;
end;
$$;

create policy lms_object_identity_gate on storage.objects as restrictive for select to authenticated
using (bucket_id not in ('lms-learning-resources', 'lms-assignment-submissions') or (select lms_private.session_allowed()));

create function lms_private.assert_account_operator(actor uuid)
returns void language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
    join public.user_roles r on r.user_id = p.id
    where p.id = actor and p.suspended_at is null and u.email_confirmed_at is not null
    and r.role_code in ('admin', 'super_admin')
  ) then
    raise exception 'Account operator required' using errcode = '42501';
  end if;
end;
$$;

create function lms_private.lookup_account(actor uuid, lookup_email text)
returns table (user_id uuid, registered_email text)
language plpgsql security definer set search_path = '' as $$
begin
  perform lms_private.assert_account_operator(actor);
  return query select u.id, u.email::text
  from auth.users u where lower(u.email) = lower(lookup_email) and not coalesce(u.is_anonymous,false);
end;
$$;

create function lms_private.manage_account(actor uuid, target uuid, operation text, cohort uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform lms_private.assert_account_operator(actor);
  perform 1 from public.profiles where id = target for update;
  if not found or target = actor or exists (
    select 1 from public.user_roles where user_id = target and role_code in ('admin','super_admin')
  ) then
    raise exception 'This account cannot be changed' using errcode = '42501';
  end if;
  case operation
    when 'suspend' then
      update public.profiles set suspended_at = coalesce(suspended_at,now()), suspended_by = actor where id = target;
      delete from auth.sessions where user_id = target;
    when 'restore' then
      update public.profiles set suspended_at = null, suspended_by = null where id = target;
    when 'add_instructor' then
      insert into public.user_roles(user_id,role_code,assigned_by) values(target,'instructor',actor) on conflict do nothing;
    when 'remove_instructor' then
      delete from public.cohort_instructors where instructor_id = target;
      delete from public.user_roles where user_id = target and role_code = 'instructor';
    when 'assign_cohort' then
      if cohort is null or not exists(select 1 from public.user_roles where user_id=target and role_code='instructor') then
        raise exception 'Instructor and cohort required' using errcode = '23514';
      end if;
      insert into public.cohort_instructors (cohort_id, instructor_id) values (cohort,target) on conflict do nothing;
    when 'remove_cohort' then
      delete from public.cohort_instructors where cohort_id=cohort and instructor_id=target;
    else raise exception 'Unknown account operation' using errcode = '22023';
  end case;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
  values(actor,'account.'||operation,'profile',target);
end;
$$;

create function lms_private.approve_enrolment(
  actor uuid, target uuid, offering uuid, cohort uuid default null, existing uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  enrolment public.enrolments%rowtype;
  item public.offerings%rowtype;
begin
  perform lms_private.assert_account_operator(actor);
  perform 1 from public.profiles where id=target and suspended_at is null for update;
  if not found or actor=target then raise exception 'Ineligible learner' using errcode='42501'; end if;
  select * into strict item from public.offerings where id=offering and status='published';
  if not exists(select 1 from public.courses where id=item.course_id and status='published')
    or (item.mode='instructor_led' and not exists(
      select 1 from public.cohorts c where c.id=cohort and c.offering_id=item.id and c.status='published'
    ))
    or (item.mode='self_paced' and cohort is not null)
  then raise exception 'Ineligible offering or cohort' using errcode='23514'; end if;

  if existing is null then
    if exists (select 1 from public.enrolments e where e.student_id=target and e.offering_id=offering
      and e.cohort_id is not distinct from cohort and e.status in ('pending','approved')) then
      raise exception 'Use the existing enrolment' using errcode='23505';
    end if;
    insert into public.enrolments(student_id,offering_id,course_id,mode,cohort_id,status,approved_at,approved_by)
    values(target,item.id,item.course_id,item.mode,cohort,'approved',now(),actor) returning * into enrolment;
  else
    select * into strict enrolment from public.enrolments e
      where id=existing and student_id=target and offering_id=offering and cohort_id is not distinct from cohort
      for update;
    if enrolment.status <> 'pending' then raise exception 'Enrolment is not pending' using errcode='23514'; end if;
    if enrolment.order_id is not null and not exists (
      select 1 from public.orders o join public.payments p on p.order_id=o.id
      where o.id=enrolment.order_id and o.status='confirmed' and p.status='succeeded'
        and p.currency=o.currency and p.amount_minor>=o.total_minor
    ) then raise exception 'Confirmed payment required' using errcode='23514'; end if;
    update public.enrolments set status='approved',approved_at=now(),approved_by=actor
    where id=enrolment.id;
  end if;
  insert into public.access_entitlements(enrolment_id,status) values(enrolment.id,'active')
  on conflict(enrolment_id) do update set status='active', starts_at=now(), expires_at=null;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
  values(actor,case when existing is null then 'enrolment.staff_assigned' else 'enrolment.approved' end,'enrolment',enrolment.id);
  return enrolment.id;
end;
$$;

create function lms_private.invitation_eligibility(target uuid)
returns table (learner uuid, registered_email text, has_password boolean)
language sql stable security definer set search_path = '' as $$
  select e.student_id,u.email::text, (coalesce(u.encrypted_password,'')<>'' or u.email_confirmed_at is not null)
  from public.enrolments e join public.profiles p on p.id=e.student_id
  join auth.users u on u.id=e.student_id join public.access_entitlements a on a.enrolment_id=e.id
  join public.offerings o on o.id=e.offering_id join public.courses c on c.id=e.course_id
  left join public.cohorts h on h.id=e.cohort_id
  where e.id=target and e.status='approved' and e.approved_at<=now() and p.suspended_at is null
    and a.status='active' and a.starts_at<=now() and (a.expires_at is null or a.expires_at>now())
    and o.status='published' and c.status='published' and (h.id is null or h.status='published')
    and u.email is not null and not coalesce(u.is_anonymous,false)
$$;

create function lms_private.issue_invitation(actor uuid, enrolment uuid, digest text)
returns table (invitation_id uuid, registered_email text)
language plpgsql security definer set search_path = '' as $$
declare recipient text; issued uuid;
begin
  perform lms_private.assert_account_operator(actor);
  perform 1 from public.enrolments where id=enrolment for update;
  select t.registered_email into recipient from lms_private.invitation_eligibility(enrolment) t;
  if recipient is null then raise exception 'Enrolment is not eligible' using errcode='42501'; end if;
  if exists(select 1 from public.invitations where enrolment_id=enrolment and created_at>now()-interval '1 minute') then
    raise exception 'Wait before resending' using errcode='23514';
  end if;
  update public.invitations set revoked_at=now() where enrolment_id=enrolment and accepted_at is null and revoked_at is null;
  insert into public.invitations(enrolment_id,token_digest,expires_at) values(enrolment,digest,now()+interval '24 hours')
    returning id into issued;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id) values(actor,'invitation.issued','enrolment',enrolment);
  return query select issued,recipient;
end;
$$;

create function lms_private.invitation_state(digest text) returns text
language sql stable security definer set search_path = '' as $$
  select case when t.has_password then 'sign_in' else 'set_password' end
  from public.invitations i cross join lateral lms_private.invitation_eligibility(i.enrolment_id) t
  where i.token_digest=digest and i.expires_at>now() and i.accepted_at is null and i.revoked_at is null
$$;

create function lms_private.claim_invitation(digest text, authenticated_user uuid default null)
returns table (learner uuid, registered_email text, needs_password boolean, enrolment uuid)
language plpgsql security definer set search_path = '' as $$
declare link public.invitations%rowtype; identity record; enrolment_id_for_lock uuid;
begin
  select i.enrolment_id into enrolment_id_for_lock from public.invitations i where i.token_digest=digest;
  perform 1 from public.enrolments e where e.id=enrolment_id_for_lock for update;
  select * into link from public.invitations where token_digest=digest
    and expires_at>now() and accepted_at is null and revoked_at is null for update;
  if not found then return; end if;
  select * into identity from lms_private.invitation_eligibility(link.enrolment_id);
  if not found or (authenticated_user is not null and authenticated_user<>identity.learner)
    or (identity.has_password and authenticated_user is distinct from identity.learner)
  then return; end if;
  update public.invitations set accepted_at=now() where id=link.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
    values(identity.learner,'invitation.claimed','enrolment',link.enrolment_id);
  return query select identity.learner,identity.registered_email,not identity.has_password,link.enrolment_id;
end;
$$;

create function public.lms_lookup_account(actor uuid, lookup_email text)
returns table (user_id uuid, registered_email text)
language sql set search_path = '' as $$ select * from lms_private.lookup_account($1,$2) $$;

create function public.lms_manage_account(actor uuid, target uuid, operation text, cohort uuid default null)
returns void language sql set search_path = '' as $$ select lms_private.manage_account($1,$2,$3,$4) $$;

create function public.lms_approve_enrolment(actor uuid, target uuid, offering uuid, cohort uuid default null, existing uuid default null)
returns uuid language sql set search_path = '' as $$ select lms_private.approve_enrolment($1,$2,$3,$4,$5) $$;

create function public.lms_issue_invitation(actor uuid, enrolment uuid, digest text)
returns table (invitation_id uuid, registered_email text)
language sql set search_path = '' as $$ select * from lms_private.issue_invitation($1,$2,$3) $$;

create function public.lms_invitation_state(digest text)
returns text language sql stable set search_path = '' as $$ select lms_private.invitation_state($1) $$;

create function public.lms_claim_invitation(digest text, authenticated_user uuid default null)
returns table (learner uuid, registered_email text, needs_password boolean, enrolment uuid)
language sql set search_path = '' as $$ select * from lms_private.claim_invitation($1,$2) $$;

revoke all on function
  lms_private.assert_account_operator(uuid), lms_private.invitation_eligibility(uuid),
  public.lms_lookup_account(uuid,text), public.lms_manage_account(uuid,uuid,text,uuid),
  public.lms_approve_enrolment(uuid,uuid,uuid,uuid,uuid), public.lms_issue_invitation(uuid,uuid,text),
  public.lms_invitation_state(text), public.lms_claim_invitation(text,uuid)
from public, anon, authenticated, service_role;
grant usage on schema lms_private to service_role;
grant execute on function
  lms_private.assert_account_operator(uuid), lms_private.invitation_eligibility(uuid),
  public.lms_lookup_account(uuid,text), public.lms_manage_account(uuid,uuid,text,uuid),
  public.lms_approve_enrolment(uuid,uuid,uuid,uuid,uuid), public.lms_issue_invitation(uuid,uuid,text),
  public.lms_invitation_state(text), public.lms_claim_invitation(text,uuid)
to service_role;
revoke all on function
  lms_private.lookup_account(uuid,text), lms_private.manage_account(uuid,uuid,text,uuid),
  lms_private.approve_enrolment(uuid,uuid,uuid,uuid,uuid), lms_private.issue_invitation(uuid,uuid,text),
  lms_private.invitation_state(text), lms_private.claim_invitation(text,uuid)
from public, anon, authenticated, service_role;
grant execute on function
  lms_private.lookup_account(uuid,text), lms_private.manage_account(uuid,uuid,text,uuid),
  lms_private.approve_enrolment(uuid,uuid,uuid,uuid,uuid), lms_private.issue_invitation(uuid,uuid,text),
  lms_private.invitation_state(text), lms_private.claim_invitation(text,uuid)
to service_role;

commit;
