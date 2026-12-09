begin;

create index if not exists payments_reporting_settled on public.payments (settled_at, currency)
  where status = 'succeeded';
create index if not exists assignments_submitted_enrolment on public.assignment_submissions (enrolment_id, submitted_at desc)
  where status in ('submitted','graded');

create function lms_private.dashboard_summary()
returns table (students bigint, active_enrolments bigint, pending_enrolments bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select lms_private.session_allowed() and lms_private.has_permission('enrolment.manage')
    and lms_private.has_permission('identity.read')) then raise insufficient_privilege; end if;
  return query select
    (select count(*) from public.user_roles r where r.role_code='student'
      and not exists (select 1 from public.user_roles staff where staff.user_id=r.user_id
        and staff.role_code in ('instructor','admin','super_admin'))),
    (select count(*) from public.enrolments e join public.access_entitlements a on a.enrolment_id=e.id
      join public.profiles p on p.id=e.student_id
      where p.suspended_at is null and e.status='approved' and e.approved_at<=now()
        and a.status='active' and a.starts_at<=now() and (a.expires_at is null or a.expires_at>now())),
    (select count(*) from public.enrolments e where e.status='pending');
end;
$$;

create function public.lms_dashboard_summary()
returns table (students bigint, active_enrolments bigint, pending_enrolments bigint)
language sql stable set search_path = '' as $$ select * from lms_private.dashboard_summary() $$;

create function lms_private.dashboard_revenue()
returns table (month date, currency text, amount_minor text, payments bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select lms_private.session_allowed() and lms_private.has_permission('billing.read')) then
    raise insufficient_privilege;
  end if;
  return query
    select date_trunc('month', p.settled_at at time zone 'UTC')::date, p.currency,
      sum(p.amount_minor)::text, count(*)
    from public.payments p
    where p.status='succeeded' and p.settled_at <= now()
      and p.settled_at >= (date_trunc('month', now() at time zone 'UTC') - interval '11 months') at time zone 'UTC'
    group by 1,2 order by 1,2;
end;
$$;

create function public.lms_dashboard_revenue()
returns table (month date, currency text, amount_minor text, payments bigint)
language sql stable set search_path = '' as $$ select * from lms_private.dashboard_revenue() $$;

create function lms_private.dashboard_list(area text, needle text, state text, alphabetical boolean, page_number integer)
returns table (id text, label text, detail text, status text, occurred_at timestamptz, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare scope text;
begin
  scope := case area
    when 'students' then 'identity.read' when 'instructors' then 'identity.read'
    when 'payments' then 'billing.read' when 'enrolments' then 'enrolment.manage'
    when 'audit' then 'audit.read' when 'settings' then 'settings.manage'
    when 'programmes' then 'catalogue.manage' when 'cohorts' then 'catalogue.manage'
    when 'performance' then 'catalogue.manage' when 'assessments' then 'catalogue.manage'
    when 'assignments' then 'catalogue.manage' when 'videos' then 'catalogue.manage'
    when 'resources' then 'catalogue.manage' when 'certificates' then 'catalogue.manage' end;
  if scope is null or not (select lms_private.session_allowed() and lms_private.has_permission(scope)) then
    raise insufficient_privilege;
  end if;
  if length(coalesce(needle,''))>120 or length(coalesce(state,''))>60
    or page_number is null or page_number not between 1 and 100000 then raise invalid_parameter_value; end if;
  return query with records(key, name, subtitle, row_state, changed_at) as (
    select p.id::text,p.title,p.slug,p.status::text,p.updated_at from public.programmes p where area='programmes'
    union all select c.id::text,c.name,p.title,c.status::text,c.starts_at
      from public.cohorts c join public.courses p on p.id=c.course_id where area='cohorts'
    union all select p.id::text,coalesce(nullif(p.display_name,''),'Unnamed account'),'',
        case when p.suspended_at is null then 'active' else 'suspended' end,p.created_at
      from public.profiles p join public.user_roles r on r.user_id=p.id
      where (area='instructors' and r.role_code='instructor') or
        (area='students' and r.role_code='student' and not exists (
          select 1 from public.user_roles staff where staff.user_id=p.id and staff.role_code in ('admin','super_admin','instructor')))
    union all select e.id::text,coalesce(nullif(p.display_name,''),'Unnamed account'),c.title,e.status::text,e.created_at
      from public.enrolments e join public.profiles p on p.id=e.student_id join public.courses c on c.id=e.course_id
      where area='enrolments' and (state is distinct from 'active' or (e.status='approved' and e.approved_at<=now()
        and p.suspended_at is null and exists (select 1 from public.access_entitlements a where a.enrolment_id=e.id
          and a.status='active' and a.starts_at<=now() and (a.expires_at is null or a.expires_at>now()))))
    union all select p.id::text,o.reference::text,p.currency || ' ' || p.amount_minor::text,p.status::text,
        coalesce(p.settled_at,p.created_at)
      from public.payments p join public.orders o on o.id=p.order_id where area='payments'
    union all select c.id::text,c.title,
        count(e.id)::text || ' enrolments · ' || count(e.id) filter (where e.status='approved')::text || ' approved · ' ||
        count(e.id) filter (where exists (select 1 from public.certificates x where x.enrolment_id=e.id and x.revoked_at is null))::text || ' certified',
        c.status::text,c.updated_at from public.courses c left join public.enrolments e on e.course_id=c.id
        where area='performance' group by c.id
    union all select a.lesson_id::text,a.title,c.title,a.status::text,a.updated_at
      from public.assessments a join public.courses c on c.id=a.course_id where area='assessments'
    union all select a.lesson_id::text,a.title,c.title,a.status::text,a.updated_at
      from public.assignments a join public.courses c on c.id=a.course_id where area='assignments'
    union all select l.id::text,l.title,c.title,l.status::text,l.updated_at
      from public.lessons l join public.courses c on c.id=l.course_id
      where area='videos' and (exists(select 1 from public.lesson_media m where m.lesson_id=l.id)
        or exists(select 1 from public.lesson_videos v where v.lesson_id=l.id))
    union all select r.id::text,r.title,r.lesson_id::text,r.status::text,r.updated_at
      from public.learning_resources r where area='resources'
    union all select x.id::text,x.recipient_name,x.course_title,case when x.revoked_at is null then 'issued' else 'revoked' end,
        coalesce(x.revoked_at,x.issued_at) from public.certificates x where area='certificates'
    union all select a.id::text,a.action,a.entity_type,'recorded',a.created_at from public.audit_logs a where area='audit'
    union all select p.key,p.key,case when p.key='support_url' then p.value #>> '{}' else '' end,
        'configured',p.updated_at from public.platform_settings p where area='settings'
  ), matches as (
    select * from records r where (coalesce(state,'')='' or r.row_state=state or (area='enrolments' and state='active'))
      and (coalesce(needle,'')='' or strpos(lower(concat_ws(' ',r.name,r.subtitle,r.key)),lower(needle))>0)
  ), windowed as (
    select * from matches m order by case when alphabetical then lower(m.name) end, m.changed_at desc, m.key
    limit 20 offset ((page_number-1)*20)
  )
  select w.key,w.name,w.subtitle,w.row_state,w.changed_at,t.size
    from (select count(*) size from matches) t left join windowed w on true
    order by case when alphabetical then lower(w.name) end,w.changed_at desc,w.key;
end;
$$;
create function public.lms_dashboard_list(area text, needle text, state text, alphabetical boolean, page_number integer)
returns table (id text, label text, detail text, status text, occurred_at timestamptz, total bigint)
language sql stable set search_path = '' as $$ select * from lms_private.dashboard_list($1,$2,$3,$4,$5) $$;

-- An assigned cohort never grants access to self-paced learners or another cohort.
create function lms_private.teaches_self_paced(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select lms_private.has_permission('cohort.teach') and (
    exists (select 1 from public.course_instructors i where i.course_id=target and i.instructor_id=(select auth.uid()))
    or exists (select 1 from public.programme_instructors i join public.programme_courses pc on pc.programme_id=i.programme_id
      where pc.course_id=target and i.instructor_id=(select auth.uid()))
  )
$$;
revoke all on function lms_private.teaches_self_paced(uuid) from public,anon,authenticated;
grant execute on function lms_private.teaches_self_paced(uuid) to authenticated;

create or replace function lms_private.can_review_work(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.enrolments e where e.id=target and
    (lms_private.has_permission('catalogue.manage') or lms_private.teaches_cohort(e.cohort_id)
      or (e.mode='self_paced' and lms_private.teaches_self_paced(e.course_id))))
$$;
create or replace function lms_private.can_read_work(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select lms_private.can_review_work(target) or exists (
    select 1 from public.enrolments e where e.id=target and e.student_id=(select auth.uid()))
$$;
create policy assigned_programmes_read on public.programmes for select to authenticated using (
  (select lms_private.has_permission('cohort.teach')) and exists (
    select 1 from public.programme_instructors i where i.programme_id=programmes.id and i.instructor_id=(select auth.uid()))
);
create policy self_paced_enrolments_read on public.enrolments for select to authenticated
  using (mode='self_paced' and lms_private.teaches_self_paced(course_id));
create policy self_paced_learner_profiles_read on public.profiles for select to authenticated using (
  exists (select 1 from public.enrolments e where e.student_id=profiles.id
    and e.mode='self_paced' and lms_private.teaches_self_paced(e.course_id))
);

create function lms_private.dashboard_roster(target uuid, page_number integer, self_paced boolean)
returns table (id uuid, student_name text, status text, completed bigint, published bigint, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if self_paced is null or not lms_private.session_allowed() or not (case when self_paced then
    lms_private.has_permission('catalogue.manage') or lms_private.teaches_self_paced(target)
    else lms_private.can_edit_cohort(target) end) then raise insufficient_privilege; end if;
  if page_number is null or page_number not between 1 and 100000 then raise invalid_parameter_value; end if;
  return query with members as (
    select e.id,coalesce(nullif(p.display_name,''),'Unnamed learner') as name,e.status::text as state,e.course_id
    from public.enrolments e join public.profiles p on p.id=e.student_id
    where (not self_paced and e.cohort_id=target) or (self_paced and e.mode='self_paced' and e.course_id=target)
  ), windowed as (
    select * from members m order by lower(m.name),m.id limit 20 offset (page_number-1)*20
  )
  select m.id,m.name,m.state,
    (select count(*) from public.student_progress p join public.lessons l on l.id=p.lesson_id
      join public.modules x on x.id=l.module_id where p.enrolment_id=m.id and p.completed_at is not null
      and l.status='published' and x.status='published'),
    (select count(*) from public.lessons l join public.modules x on x.id=l.module_id
      where l.course_id=m.course_id and l.status='published' and x.status='published'), totals.size
  from (select count(*) size from members) totals left join windowed m on true order by lower(m.name),m.id;
end;
$$;
create function public.lms_dashboard_roster(target uuid, page_number integer, self_paced boolean default false)
returns table (id uuid, student_name text, status text, completed bigint, published bigint, total bigint)
language sql stable set search_path = '' as $$ select * from lms_private.dashboard_roster($1,$2,$3) $$;

create function lms_private.dashboard_grade(target uuid, score numeric, commentary text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare work public.assignment_submissions%rowtype;
declare result uuid;
begin
  if not lms_private.session_allowed() then raise insufficient_privilege; end if;
  select * into work from public.assignment_submissions s where s.id=target for update;
  if not found or not lms_private.can_review_work(work.enrolment_id)
    or exists (select 1 from public.enrolments e where e.id=work.enrolment_id and e.student_id=(select auth.uid()))
  then raise insufficient_privilege; end if;
  if work.status not in ('submitted','graded') or score is null or not (score between 0 and 100)
    or scale(score)>2 or commentary is null or length(commentary)>6000 then raise check_violation; end if;
  insert into public.grades(submission_id,graded_by,score_percent,feedback,graded_at,published_at)
    values(target,(select auth.uid()),score,commentary,now(),now())
    on conflict(submission_id) do update set graded_by=excluded.graded_by,score_percent=excluded.score_percent,
      feedback=excluded.feedback,graded_at=excluded.graded_at,published_at=excluded.published_at returning id into result;
  update public.assignment_submissions set status='graded' where id=target;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
    values((select auth.uid()),'assignment.grade_published','grade',result);
  return result;
end;
$$;
create function public.lms_dashboard_grade(target uuid, score numeric, commentary text)
returns uuid language sql set search_path = '' as $$ select lms_private.dashboard_grade($1,$2,$3) $$;

create function lms_private.dashboard_certificate(operation text, target uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid;
declare enrolment public.enrolments%rowtype;
begin
  if not (select lms_private.session_allowed() and lms_private.has_permission('catalogue.manage')) then
    raise insufficient_privilege;
  end if;
  if operation='issue' then
    select * into strict enrolment from public.enrolments e where e.id=target for update;
    if enrolment.status<>'approved' or not lms_private.course_published(enrolment.course_id) or not exists (
      select 1 from public.lessons l join public.modules m on m.id=l.module_id
      where l.course_id=enrolment.course_id and l.status='published' and m.status='published'
    ) or exists (
      select 1 from public.lessons l join public.modules m on m.id=l.module_id
      where l.course_id=enrolment.course_id and l.status='published' and m.status='published'
        and not exists (select 1 from public.student_progress p where p.enrolment_id=target
          and p.lesson_id=l.id and p.completed_at is not null)
    ) or not exists (
      select 1 from public.profiles p where p.id=enrolment.student_id and btrim(p.display_name)<>'' and p.suspended_at is null
    ) then raise check_violation; end if;
    insert into public.certificates(enrolment_id,recipient_name,course_title)
      select target,p.display_name,c.title from public.profiles p cross join public.courses c
      where p.id=enrolment.student_id and c.id=enrolment.course_id
      on conflict (enrolment_id) where revoked_at is null do nothing returning id into result;
    if result is null then return (select x.id from public.certificates x where x.enrolment_id=target and x.revoked_at is null); end if;
  elsif operation='revoke' then
    update public.certificates x set revoked_at=now() where x.id=target and x.revoked_at is null returning x.id into result;
    if result is null then raise no_data_found; end if;
  else raise invalid_parameter_value;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
    values((select auth.uid()),'certificate.'||operation,'certificate',result);
  return result;
end;
$$;
create function public.lms_dashboard_certificate(operation text, target uuid)
returns uuid language sql set search_path = '' as $$ select lms_private.dashboard_certificate($1,$2) $$;

create function lms_private.dashboard_support(url text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (select lms_private.session_allowed() and lms_private.has_permission('settings.manage')) then
    raise insufficient_privilege;
  end if;
  if url is null or length(url)>400 or url !~ '^https://[a-zA-Z0-9.-]+(:[0-9]+)?(/[^[:space:]]*)?$'
    or strpos(url,chr(92))>0 then raise invalid_parameter_value; end if;
  insert into public.platform_settings(key,value) values('support_url',to_jsonb(url))
    on conflict(key) do update set value=excluded.value,updated_at=now();
  insert into public.audit_logs(actor_id,action,entity_type) values((select auth.uid()),'settings.support_updated','platform_settings');
end;
$$;
create function public.lms_dashboard_support(url text)
returns void language sql set search_path = '' as $$ select lms_private.dashboard_support($1) $$;
create function lms_private.dashboard_support_url()
returns text language sql stable security definer set search_path = '' as $$
  select p.value #>> '{}' from public.platform_settings p where p.key='support_url' and (select lms_private.session_allowed())
$$;
create function public.lms_dashboard_support_url()
returns text language sql stable set search_path = '' as $$ select lms_private.dashboard_support_url() $$;

revoke all on function
  public.lms_dashboard_summary(), lms_private.dashboard_summary(), public.lms_dashboard_revenue(), lms_private.dashboard_revenue(),
  public.lms_dashboard_list(text,text,text,boolean,integer), lms_private.dashboard_list(text,text,text,boolean,integer),
  public.lms_dashboard_roster(uuid,integer,boolean), lms_private.dashboard_roster(uuid,integer,boolean),
  public.lms_dashboard_grade(uuid,numeric,text), lms_private.dashboard_grade(uuid,numeric,text),
  public.lms_dashboard_certificate(text,uuid), lms_private.dashboard_certificate(text,uuid),
  public.lms_dashboard_support(text), lms_private.dashboard_support(text),
  public.lms_dashboard_support_url(), lms_private.dashboard_support_url()
from public,anon,authenticated;
grant execute on function
  public.lms_dashboard_summary(), lms_private.dashboard_summary(), public.lms_dashboard_revenue(), lms_private.dashboard_revenue(),
  public.lms_dashboard_list(text,text,text,boolean,integer), lms_private.dashboard_list(text,text,text,boolean,integer),
  public.lms_dashboard_roster(uuid,integer,boolean), lms_private.dashboard_roster(uuid,integer,boolean),
  public.lms_dashboard_grade(uuid,numeric,text), lms_private.dashboard_grade(uuid,numeric,text),
  public.lms_dashboard_certificate(text,uuid), lms_private.dashboard_certificate(text,uuid),
  public.lms_dashboard_support(text), lms_private.dashboard_support(text),
  public.lms_dashboard_support_url(), lms_private.dashboard_support_url()
to authenticated;

commit;
