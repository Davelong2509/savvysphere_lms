begin;

create type public.lesson_kind as enum ('text','video','live','recording','assessment','assignment');
create type public.release_kind as enum ('immediate','date','offset','manual','prerequisites');

alter table public.programmes add column cover_key text unique;
alter table public.offerings add column access_days integer check (access_days between 1 and 3650);
alter table public.lessons
  add column kind public.lesson_kind not null default 'text',
  add column summary text not null default '',
  add column duration_minutes integer check (duration_minutes between 1 and 1440);
alter table public.assessments add column instructions text not null default '';
alter table public.cohort_schedule_items
  add column lesson_id uuid references public.lessons(id),
  add column join_url text check (join_url ~* '^https://([a-z0-9-]+[.])*zoom[.]us/(j|my|w)/[^[:space:]]+$');
alter table public.cohort_lesson_releases
  alter column releases_at drop not null,
  add column rule public.release_kind not null default 'date',
  add column offset_days integer check (offset_days between -365 and 3650),
  add column unlocked_at timestamptz,
  add constraint release_rule_parameters check ((rule='date') = (releases_at is not null)
    and (rule='offset') = (offset_days is not null));

create table public.programme_instructors (
  programme_id uuid not null references public.programmes(id) on delete cascade,
  instructor_id uuid not null references public.profiles(id) on delete cascade,
  primary key(programme_id,instructor_id)
);
create index programme_instructor_account on public.programme_instructors(instructor_id,programme_id);
create table public.course_instructors (
  course_id uuid not null references public.courses(id) on delete cascade,
  instructor_id uuid not null references public.profiles(id) on delete cascade,
  primary key(course_id,instructor_id)
);
create index course_instructor_account on public.course_instructors(instructor_id,course_id);
create table public.course_prerequisites (
  course_id uuid not null references public.courses(id) on delete cascade,
  required_course_id uuid not null references public.courses(id),
  primary key(course_id,required_course_id),
  check (course_id<>required_course_id)
);
create table public.lesson_prerequisites (
  lesson_id uuid not null,
  required_lesson_id uuid not null,
  course_id uuid not null,
  foreign key(lesson_id,course_id) references public.lessons(id,course_id) on delete cascade,
  foreign key(required_lesson_id,course_id) references public.lessons(id,course_id),
  primary key(lesson_id,required_lesson_id),
  check (lesson_id<>required_lesson_id)
);
create table public.lesson_media (
  lesson_id uuid primary key references public.lessons(id) on delete cascade,
  object_key text not null unique,
  mime_type text not null check (mime_type in ('video/mp4','video/webm'))
);

create or replace function lms_private.teaches_course(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select lms_private.has_permission('cohort.teach') and (
    exists(select 1 from public.course_instructors where instructor_id=(select auth.uid()) and course_id=target)
    or exists(select 1 from public.programme_instructors i join public.programme_courses pc on pc.programme_id=i.programme_id
      where i.instructor_id=(select auth.uid()) and pc.course_id=target)
    or exists(select 1 from public.cohort_instructors i join public.cohorts c on c.id=i.cohort_id
      where i.instructor_id=(select auth.uid()) and c.course_id=target))
$$;

create function lms_private.can_edit_course(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select lms_private.session_allowed() and (lms_private.has_permission('catalogue.manage') or lms_private.teaches_course(target))
$$;
create function lms_private.can_edit_cohort(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select lms_private.session_allowed() and (lms_private.has_permission('catalogue.manage') or lms_private.teaches_cohort(target))
$$;

create function lms_private.course_published(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.courses where id=target and status='published') and
    (not exists(select 1 from public.programme_courses where course_id=target)
    or exists(select 1 from public.programme_courses pc join public.programmes p on p.id=pc.programme_id
      where pc.course_id=target and p.status='published'))
$$;

create function lms_private.course_prerequisites_met(learner uuid, target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.course_prerequisites pre
    where pre.course_id=target and not exists (
      select 1 from public.enrolments e
      where e.student_id=learner and e.course_id=pre.required_course_id and e.status='approved'
        and exists(select 1 from public.lessons l join public.modules m on m.id=l.module_id
          where l.course_id=e.course_id and l.status='published' and m.status='published')
        and not exists(
          select 1 from public.lessons l join public.modules m on m.id=l.module_id
          where l.course_id=e.course_id and l.status='published' and m.status='published'
            and not exists(select 1 from public.student_progress p
              where p.enrolment_id=e.id and p.lesson_id=l.id and p.completed_at is not null)
        )
    )
  )
$$;

create or replace function lms_private.active_enrolments()
returns table (enrolment_id uuid, course_id uuid, cohort_id uuid, mode public.learning_mode)
language sql stable security definer set search_path = '' as $$
  select e.id,e.course_id,e.cohort_id,e.mode
  from public.enrolments e join public.access_entitlements a on a.enrolment_id=e.id
  join public.offerings o on o.id=e.offering_id left join public.cohorts h on h.id=e.cohort_id
  where e.student_id=(select auth.uid()) and lms_private.session_allowed()
    and lms_private.has_permission('learning.participate')
    and e.status='approved' and e.approved_at<=now() and a.status='active'
    and a.starts_at<=now() and (a.expires_at is null or a.expires_at>now())
    and o.status='published' and lms_private.course_published(e.course_id)
    and (h.id is null or h.status='published')
    and lms_private.course_prerequisites_met(e.student_id,e.course_id)
$$;

create function lms_private.lesson_released(learner_enrolment uuid, learner_cohort uuid, target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists(
    select 1 from public.lesson_prerequisites pre where pre.lesson_id=target
    and not exists(select 1 from public.student_progress p where p.lesson_id=pre.required_lesson_id
      and p.enrolment_id=learner_enrolment and p.completed_at is not null)
  ) and (learner_cohort is null or exists(
    select 1 from public.cohort_lesson_releases r join public.cohorts h on h.id=r.cohort_id
    where r.cohort_id=learner_cohort and r.lesson_id=target
    and ((r.unlocked_at is not null and r.unlocked_at<=now()) or
      case r.rule
        when 'immediate' then true
        when 'date' then r.releases_at<=now()
        when 'offset' then ((h.starts_at at time zone h.time_zone) + make_interval(days=>r.offset_days)) at time zone h.time_zone <= now()
        when 'manual' then false
        when 'prerequisites' then exists(select 1 from public.lesson_prerequisites p where p.lesson_id=target)
      end)
  ))
$$;

create or replace function lms_private.can_read_lesson(target uuid, scoped_enrolment uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select lms_private.session_allowed() and exists(
    select 1 from public.lessons l join public.modules m on m.id=l.module_id where l.id=target and (
      (scoped_enrolment is null and lms_private.can_edit_course(l.course_id))
      or (l.status='published' and m.status='published' and exists(
        select 1 from lms_private.active_enrolments() e where e.course_id=l.course_id
          and (scoped_enrolment is null or e.enrolment_id=scoped_enrolment)
          and lms_private.lesson_released(e.enrolment_id,e.cohort_id,l.id)
      ))
    )
  )
$$;

create or replace function lms_private.can_read_schedule(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select lms_private.session_allowed() and exists (
    select 1 from public.cohort_schedule_items s where s.id=target and (
      lms_private.can_edit_cohort(s.cohort_id)
      or (s.status='published' and exists(
        select 1 from lms_private.active_enrolments() e where e.cohort_id=s.cohort_id
        and (s.lesson_id is null or lms_private.can_read_lesson(s.lesson_id,e.enrolment_id))
      ))
    )
  )
$$;

alter policy releases_read on public.cohort_lesson_releases using (
  lms_private.can_edit_cohort(cohort_id) or exists(
    select 1 from lms_private.active_enrolments() e
    where e.cohort_id=cohort_lesson_releases.cohort_id
      and lms_private.can_read_lesson(cohort_lesson_releases.lesson_id,e.enrolment_id)
  )
);

create function lms_private.cap_entitlement() returns trigger
language plpgsql set search_path = '' as $$
declare duration integer;
begin
  if new.status='active' and (tg_op='INSERT' or old.status<>'active' or new.starts_at is distinct from old.starts_at) then
    select o.access_days into duration from public.enrolments e join public.offerings o on o.id=e.offering_id where e.id=new.enrolment_id;
    if duration is not null then
      new.expires_at:=least(new.expires_at,new.starts_at+duration*interval '24 hours');
    end if;
  end if;
  return new;
end;
$$;
create trigger enforce_access_duration before insert or update on public.access_entitlements
for each row execute function lms_private.cap_entitlement();

alter table public.programme_instructors enable row level security;
alter table public.course_instructors enable row level security;
alter table public.course_prerequisites enable row level security;
alter table public.lesson_prerequisites enable row level security;
alter table public.lesson_media enable row level security;
revoke all on public.programme_instructors,public.course_instructors,public.course_prerequisites,public.lesson_prerequisites,public.lesson_media from public,anon,authenticated,service_role;
grant select on public.programme_instructors,public.course_instructors,public.course_prerequisites,public.lesson_prerequisites,public.lesson_media to authenticated;
grant select,insert,update,delete on public.programme_instructors,public.course_instructors,public.course_prerequisites,public.lesson_prerequisites,public.lesson_media to service_role;
create policy programme_instructor_read on public.programme_instructors for select to authenticated using (
  lms_private.session_allowed() and (instructor_id=(select auth.uid()) or lms_private.has_permission('catalogue.manage')));
alter policy programmes_read on public.programmes using (
  status='published' or (select lms_private.has_permission('catalogue.manage')) or
    ((select lms_private.has_permission('cohort.teach')) and exists(
      select 1 from public.programme_instructors i where i.programme_id=programmes.id and i.instructor_id=(select auth.uid())
    ))
);
create policy course_instructor_read on public.course_instructors for select to authenticated using (
  lms_private.session_allowed() and (instructor_id=(select auth.uid()) or lms_private.has_permission('catalogue.manage')));
create policy course_prerequisites_read on public.course_prerequisites for select to authenticated using (lms_private.can_edit_course(course_id));
create policy lesson_prerequisites_read on public.lesson_prerequisites for select to authenticated using (lms_private.can_edit_course(course_id));
create policy lesson_media_read on public.lesson_media for select to authenticated using (lms_private.can_read_lesson(lesson_id));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('lms-programme-covers','lms-programme-covers',false,3145728,array['image/jpeg','image/png','image/webp']),
 ('lms-lesson-media','lms-lesson-media',false,524288000,array['video/mp4','video/webm']);

create function lms_private.can_read_curriculum_file(bucket text, key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select lms_private.session_allowed() and case
    when bucket='lms-programme-covers' then exists(select 1 from public.programmes p where p.cover_key=key
      and (p.status='published' or lms_private.has_permission('catalogue.manage')))
    when bucket='lms-lesson-media' then exists(select 1 from public.lesson_media f where f.object_key=key and lms_private.can_read_lesson(f.lesson_id))
    else false
  end
$$;

create policy curriculum_files_read on storage.objects for select to authenticated
using (bucket_id in ('lms-programme-covers','lms-lesson-media') and lms_private.can_read_curriculum_file(bucket_id,name));
create policy curriculum_files_boundary on storage.objects as restrictive for select to authenticated
using (bucket_id not in ('lms-programme-covers','lms-lesson-media') or lms_private.can_read_curriculum_file(bucket_id,name));
create policy curriculum_files_no_anon on storage.objects as restrictive for all to anon
using (bucket_id not in ('lms-programme-covers','lms-lesson-media'))
with check (bucket_id not in ('lms-programme-covers','lms-lesson-media'));
create policy curriculum_files_no_client_insert on storage.objects as restrictive for insert to authenticated
with check (bucket_id not in ('lms-programme-covers','lms-lesson-media'));
create policy curriculum_files_no_client_update on storage.objects as restrictive for update to authenticated
using (bucket_id not in ('lms-programme-covers','lms-lesson-media'))
with check (bucket_id not in ('lms-programme-covers','lms-lesson-media'));
create policy curriculum_files_no_client_delete on storage.objects as restrictive for delete to authenticated
using (bucket_id not in ('lms-programme-covers','lms-lesson-media'));
create policy curriculum_buckets_insert on storage.buckets as restrictive for insert to anon,authenticated
with check (id not in ('lms-programme-covers','lms-lesson-media'));
create policy curriculum_buckets_update on storage.buckets as restrictive for update to anon,authenticated
using (id not in ('lms-programme-covers','lms-lesson-media'))
with check (id not in ('lms-programme-covers','lms-lesson-media'));
create policy curriculum_buckets_delete on storage.buckets as restrictive for delete to anon,authenticated
using (id not in ('lms-programme-covers','lms-lesson-media'));

revoke all on function lms_private.can_edit_course(uuid),lms_private.can_edit_cohort(uuid),
  lms_private.course_published(uuid),lms_private.course_prerequisites_met(uuid,uuid),
  lms_private.lesson_released(uuid,uuid,uuid),lms_private.can_read_curriculum_file(text,text),
  lms_private.cap_entitlement()
from public,anon,authenticated;
grant execute on function lms_private.can_edit_course(uuid),lms_private.can_edit_cohort(uuid),
  lms_private.can_read_curriculum_file(text,text) to authenticated;

-- Single-course and single-cohort scope guards are reused for forms, uploads and learner reads.
create function lms_private.curriculum_scope(area text, target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case area
    when 'programme' then lms_private.session_allowed() and lms_private.has_permission('catalogue.manage')
      and exists(select 1 from public.programmes where id=target)
    when 'course' then lms_private.can_edit_course(target)
    when 'cohort' then lms_private.can_edit_cohort(target)
    when 'lesson' then exists(select 1 from public.lessons l where l.id=target and lms_private.can_edit_course(l.course_id))
    else false end
$$;
create function public.lms_curriculum_scope(area text, target uuid) returns boolean
language sql stable set search_path = '' as $$ select lms_private.curriculum_scope($1,$2) $$;

create function lms_private.reorder_curriculum(area text, parent_id uuid, changed_order jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare target_table text; parent_column text; item_column text; existing uuid[]; requested uuid[]; delta integer;
begin
  case area
    when 'programme_courses' then
      if not lms_private.curriculum_scope('programme',parent_id) then raise insufficient_privilege; end if;
      perform 1 from public.programmes where id=parent_id for update;
      target_table:='programme_courses'; parent_column:='programme_id'; item_column:='course_id';
    when 'modules' then
      if not lms_private.can_edit_course(parent_id) then raise insufficient_privilege; end if;
      perform 1 from public.courses where id=parent_id for update;
      target_table:='modules'; parent_column:='course_id'; item_column:='id';
    when 'lessons' then
      if not exists(select 1 from public.modules m where m.id=parent_id and lms_private.can_edit_course(m.course_id)) then raise insufficient_privilege; end if;
      perform 1 from public.modules where id=parent_id for update;
      target_table:='lessons'; parent_column:='module_id'; item_column:='id';
    else raise invalid_parameter_value;
  end case;
  if jsonb_typeof(changed_order) is distinct from 'array' or jsonb_array_length(changed_order)>1000 then raise invalid_parameter_value; end if;
  select array_agg(value::uuid order by value::uuid) into requested from jsonb_array_elements_text(changed_order);
  execute format('select array_agg(%1$I order by %1$I),coalesce(max(position),0) from public.%2$I where %3$I=$1',
    item_column,target_table,parent_column) into existing,delta using parent_id;
  if requested is distinct from existing or requested is null then
    raise exception 'The order must contain every sibling exactly once' using errcode='23514';
  end if;
  execute format('update public.%1$I set position=position+$2 where %2$I=$1',target_table,parent_column) using parent_id,delta;
  execute format('update public.%1$I t set position=r.position::integer from jsonb_array_elements_text($2) with ordinality r(id,position) where t.%2$I=$1 and t.%3$I=r.id::uuid',
    target_table,parent_column,item_column) using parent_id,changed_order;
end;
$$;

create function lms_private.set_prerequisite(area text, target uuid, required uuid, remove_edge boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare parent uuid;
begin
  -- Serialize graph edits so two concurrent requests cannot form a cycle.
  perform pg_advisory_xact_lock(482406440);
  if area='course' then
    if not lms_private.has_permission('catalogue.manage') then raise insufficient_privilege; end if;
    if remove_edge then
      delete from public.course_prerequisites where course_id=target and required_course_id=required;
      return;
    end if;
    if target=required or exists(
      with recursive walk(id) as (
        select required union select p.required_course_id from public.course_prerequisites p join walk on p.course_id=walk.id
      ) select 1 from walk where id=target
    ) then raise exception 'Course prerequisite would create a cycle' using errcode='23514'; end if;
    insert into public.course_prerequisites(course_id,required_course_id) values(target,required) on conflict do nothing;
  elsif area='lesson' then
    select course_id into strict parent from public.lessons where id=target;
    if not lms_private.can_edit_course(parent) then raise insufficient_privilege; end if;
    if remove_edge then
      delete from public.lesson_prerequisites where lesson_id=target and required_lesson_id=required;
      return;
    end if;
    if target=required or exists(
      with recursive walk(id) as (
        select required union select p.required_lesson_id from public.lesson_prerequisites p join walk on p.lesson_id=walk.id
      ) select 1 from walk where id=target
    ) then raise exception 'Lesson prerequisite would create a cycle' using errcode='23514'; end if;
    insert into public.lesson_prerequisites(lesson_id,required_lesson_id,course_id) values(target,required,parent) on conflict do nothing;
  else raise invalid_parameter_value;
  end if;
end;
$$;

create function lms_private.curriculum_write(operation text, fields jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  manager boolean := lms_private.has_permission('catalogue.manage');
  target uuid := nullif(fields->>'id','')::uuid;
  parent_id uuid := nullif(fields->>'parent','')::uuid;
  related uuid := nullif(fields->>'related','')::uuid;
  result uuid;
  course uuid;
  lesson uuid;
  position_no integer;
  cohort_id_arg uuid;
  price_currency text;
  state public.publication_state := coalesce(nullif(fields->>'status','')::public.publication_state,'draft');
  mode_value public.learning_mode;
  current_rule public.release_kind;
  key_value text := fields->>'object_key';
  bucket text;
  option_id uuid;
  choices text[];
  option_idx integer;
  label_value text := btrim(coalesce(fields->>'title',''));
begin
  if not lms_private.session_allowed() or not(manager or lms_private.has_permission('cohort.teach')) then raise insufficient_privilege; end if;
  if jsonb_typeof(fields) is distinct from 'object' or octet_length(fields::text)>150000 then raise invalid_parameter_value; end if;

  case operation
    when 'programme' then
      if not manager then raise insufficient_privilege; end if;
      if target is null then
        insert into public.programmes(title,slug,summary,status) values(label_value,fields->>'slug',coalesce(fields->>'summary',''),state)
          returning id into result;
      else
        update public.programmes set title=label_value,slug=fields->>'slug',summary=coalesce(fields->>'summary',''),status=state
          where id=target returning id into result;
      end if;
    when 'course' then
      if not manager then raise insufficient_privilege; end if;
      if target is null then
        perform 1 from public.programmes where id=parent_id for update;
        if not found then raise foreign_key_violation; end if;
        insert into public.courses(title,slug,summary,status) values(label_value,fields->>'slug',coalesce(fields->>'summary',''),state)
          returning id into result;
        insert into public.programme_courses(programme_id,course_id,position)
          select parent_id,result,coalesce(max(position),0)+1 from public.programme_courses where programme_id=parent_id;
      else
        update public.courses set title=label_value,slug=fields->>'slug',summary=coalesce(fields->>'summary',''),status=state
          where id=target returning id into result;
      end if;
    when 'programme_instructor' then
      if not manager then raise insufficient_privilege; end if;
      if coalesce((fields->>'remove')::boolean,false) then
        delete from public.programme_instructors where programme_id=parent_id and instructor_id=related;
      else
        if not exists(select 1 from public.user_roles where user_id=related and role_code='instructor') then raise insufficient_privilege; end if;
        insert into public.programme_instructors(programme_id,instructor_id) values(parent_id,related) on conflict do nothing;
      end if;
      result:=parent_id;
    when 'course_instructor' then
      if not manager then raise insufficient_privilege; end if;
      if coalesce((fields->>'remove')::boolean,false) then
        delete from public.course_instructors where course_id=parent_id and instructor_id=related;
      else
        if not exists(select 1 from public.user_roles where user_id=related and role_code='instructor') then raise insufficient_privilege; end if;
        insert into public.course_instructors(course_id,instructor_id) values(parent_id,related) on conflict do nothing;
      end if;
      result:=parent_id;
    when 'cohort_instructor' then
      if not manager then raise insufficient_privilege; end if;
      if coalesce((fields->>'remove')::boolean,false) then
        delete from public.cohort_instructors where cohort_id=parent_id and instructor_id=related;
      else
        if not exists(select 1 from public.user_roles where user_id=related and role_code='instructor') then raise insufficient_privilege; end if;
        insert into public.cohort_instructors(cohort_id,instructor_id) values(parent_id,related) on conflict do nothing;
      end if;
      result:=parent_id;
    when 'offering' then
      if not manager then raise insufficient_privilege; end if;
      if target is null then
        insert into public.offerings(course_id,mode,status,manual_approval_required,access_days)
          values(parent_id,(fields->>'mode')::public.learning_mode,state,
            coalesce((fields->>'manual')::boolean,true),nullif(fields->>'access_days','')::integer) returning id into result;
      else
        update public.offerings set status=state,manual_approval_required=coalesce((fields->>'manual')::boolean,true),
          access_days=nullif(fields->>'access_days','')::integer where id=target returning id into result;
      end if;
    when 'price' then
      if not manager then raise insufficient_privilege; end if;
      perform 1 from public.offerings where id=parent_id for update;
      if not found then raise foreign_key_violation; end if;
      price_currency:=upper(fields->>'currency');
      select id into result from public.course_prices where offering_id=parent_id and currency=price_currency
        and active and amount_minor=(fields->>'amount_minor')::bigint;
      if result is null then
        update public.course_prices set active=false where offering_id=parent_id and currency=price_currency and active;
        insert into public.course_prices(offering_id,currency,amount_minor) values(parent_id,price_currency,(fields->>'amount_minor')::bigint)
          returning id into result;
      end if;
    when 'module' then
      if target is not null then select course_id into strict parent_id from public.modules where id=target; end if;
      if not lms_private.can_edit_course(parent_id) then raise insufficient_privilege; end if;
      perform 1 from public.courses where id=parent_id for update;
      if target is null then
        insert into public.modules(course_id,title,status,position)
          select parent_id,label_value,state,coalesce(max(position),0)+1 from public.modules where course_id=parent_id returning id into result;
      else
        update public.modules set title=label_value,status=state where id=target returning id into result;
      end if;
    when 'lesson' then
      if target is not null then select module_id into strict parent_id from public.lessons where id=target; end if;
      select course_id into strict course from public.modules where id=parent_id for update;
      if not lms_private.can_edit_course(course) then raise insufficient_privilege; end if;
      if target is null then
        select coalesce(max(position),0)+1 into position_no from public.lessons where module_id=parent_id;
        insert into public.lessons(course_id,module_id,title,body,summary,kind,duration_minutes,position,status)
          values(course,parent_id,label_value,coalesce(fields->>'body',''),coalesce(fields->>'summary',''),(fields->>'kind')::public.lesson_kind,
            nullif(fields->>'duration_minutes','')::integer,position_no,state) returning id into result;
      else
        update public.lessons set title=label_value,body=coalesce(fields->>'body',''),summary=coalesce(fields->>'summary',''),
          kind=(fields->>'kind')::public.lesson_kind,duration_minutes=nullif(fields->>'duration_minutes','')::integer,status=state
          where id=target returning id into result;
      end if;
    when 'cohort' then
      if target is null then
        if not manager then raise insufficient_privilege; end if;
        select course_id,mode into strict course,mode_value from public.offerings where id=parent_id;
        if mode_value<>'instructor_led' then raise check_violation; end if;
        insert into public.cohorts(offering_id,course_id,name,starts_at,ends_at,time_zone,status)
          values(parent_id,course,label_value,(fields->>'starts_at')::timestamptz,nullif(fields->>'ends_at','')::timestamptz,
            coalesce(nullif(fields->>'time_zone',''),'Europe/London'),state) returning id into result;
      else
        if not lms_private.can_edit_cohort(target) then raise insufficient_privilege; end if;
        update public.cohorts set name=label_value,starts_at=(fields->>'starts_at')::timestamptz,
          ends_at=nullif(fields->>'ends_at','')::timestamptz,time_zone=coalesce(nullif(fields->>'time_zone',''),'Europe/London'),status=state
          where id=target returning id into result;
      end if;
    when 'schedule' then
      if target is not null then select cohort_id into strict parent_id from public.cohort_schedule_items where id=target; end if;
      if not lms_private.can_edit_cohort(parent_id) then raise insufficient_privilege; end if;
      if related is not null and not exists(select 1 from public.cohorts c join public.lessons l on l.course_id=c.course_id
        where c.id=parent_id and l.id=related and l.kind='live') then raise check_violation; end if;
      if target is null then
        insert into public.cohort_schedule_items(cohort_id,lesson_id,title,starts_at,ends_at,join_url,kind,status)
          values(parent_id,related,label_value,(fields->>'starts_at')::timestamptz,nullif(fields->>'ends_at','')::timestamptz,
            nullif(fields->>'join_url',''),coalesce(nullif(fields->>'kind',''),'session'),state) returning id into result;
      else
        update public.cohort_schedule_items set lesson_id=related,title=label_value,starts_at=(fields->>'starts_at')::timestamptz,
          ends_at=nullif(fields->>'ends_at','')::timestamptz,join_url=nullif(fields->>'join_url',''),
          kind=coalesce(nullif(fields->>'kind',''),'session'),status=state where id=target returning id into result;
      end if;
    when 'announcement' then
      if target is not null then select cohort_id into strict parent_id from public.announcements where id=target; end if;
      if not lms_private.can_edit_cohort(parent_id) then raise insufficient_privilege; end if;
      if target is null then
        insert into public.announcements(cohort_id,author_id,title,body,status,publishes_at)
          values(parent_id,actor,label_value,fields->>'body',state,coalesce(nullif(fields->>'starts_at','')::timestamptz,now()))
          returning id into result;
      else
        update public.announcements set title=label_value,body=fields->>'body',status=state,
          publishes_at=coalesce(nullif(fields->>'starts_at','')::timestamptz,now()) where id=target returning id into result;
      end if;
    when 'release' then
      if not lms_private.can_edit_cohort(parent_id) then raise insufficient_privilege; end if;
      select course_id into strict course from public.cohorts where id=parent_id;
      current_rule:=(fields->>'rule')::public.release_kind;
      insert into public.cohort_lesson_releases(cohort_id,lesson_id,course_id,rule,releases_at,offset_days)
        values(parent_id,related,course,current_rule,
          case when current_rule='date' then nullif(fields->>'starts_at','')::timestamptz end,
          case when current_rule='offset' then nullif(fields->>'offset_days','')::integer end)
        on conflict(cohort_id,lesson_id) do update set rule=excluded.rule,releases_at=excluded.releases_at,
          offset_days=excluded.offset_days,unlocked_at=null;
      result:=related;
    when 'unlock' then
      if not lms_private.can_edit_cohort(parent_id) then raise insufficient_privilege; end if;
      update public.cohort_lesson_releases set unlocked_at=case when coalesce((fields->>'remove')::boolean,false) then null else now() end
        where cohort_id=parent_id and lesson_id=related returning lesson_id into result;
    when 'deadline' then
      if not lms_private.can_edit_cohort(parent_id) then raise insufficient_privilege; end if;
      select course_id into strict course from public.cohorts where id=parent_id;
      if coalesce((fields->>'remove')::boolean,false) then
        delete from public.cohort_assignment_deadlines where cohort_id=parent_id and assignment_id=related;
      else
        insert into public.cohort_assignment_deadlines(cohort_id,assignment_id,course_id,due_at)
          values(parent_id,related,course,(fields->>'starts_at')::timestamptz)
          on conflict(cohort_id,assignment_id) do update set due_at=excluded.due_at;
      end if;
      result:=related;
    when 'assessment' then
      if target is not null then select lesson_id into strict parent_id from public.assessments where id=target; end if;
      select course_id into strict course from public.lessons where id=parent_id;
      if not lms_private.can_edit_course(course) then raise insufficient_privilege; end if;
      if target is null then
        insert into public.assessments(course_id,lesson_id,title,instructions,status,pass_percent,max_attempts)
          values(course,parent_id,label_value,coalesce(fields->>'body',''),state,coalesce(nullif(fields->>'pass_percent','')::smallint,70),
            nullif(fields->>'max_attempts','')::smallint) returning id into result;
      else
        update public.assessments set title=label_value,instructions=coalesce(fields->>'body',''),status=state,
          pass_percent=coalesce(nullif(fields->>'pass_percent','')::smallint,70),max_attempts=nullif(fields->>'max_attempts','')::smallint
          where id=target returning id into result;
      end if;
    when 'question' then
      if target is not null then select assessment_id into strict parent_id from public.quiz_questions where id=target; end if;
      select course_id into strict course from public.assessments where id=parent_id for update;
      if not lms_private.can_edit_course(course) then raise insufficient_privilege; end if;
      if exists(select 1 from public.quiz_attempts where assessment_id=parent_id) then
        raise exception 'Create a new assessment to change questions after submissions' using errcode='23514';
      end if;
      if coalesce((fields->>'remove')::boolean,false) then
        delete from public.quiz_options where question_id=target;
        delete from public.quiz_questions where id=target returning id into result;
      else
        choices:=array(select btrim(value) from jsonb_array_elements_text(fields->'choices') where btrim(value)<>'');
        option_idx:=(fields->>'answer')::integer;
        if cardinality(choices) not between 2 and 6 or option_idx is null or option_idx not between 1 and cardinality(choices) then
          raise check_violation;
        end if;
        if target is null then
          insert into public.quiz_questions(assessment_id,position,prompt,points)
            select parent_id,coalesce(max(position),0)+1,label_value,coalesce(nullif(fields->>'points','')::integer,1)
            from public.quiz_questions where assessment_id=parent_id returning id into result;
        else
          update public.quiz_questions set prompt=label_value,points=coalesce(nullif(fields->>'points','')::integer,1)
            where id=target returning id into result;
          delete from public.quiz_options where question_id=target;
        end if;
        for position_no in 1..cardinality(choices) loop
          insert into public.quiz_options(question_id,position,label) values(result,position_no,choices[position_no]) returning id into option_id;
          if position_no=option_idx then insert into public.quiz_answer_keys(question_id,option_id) values(result,option_id); end if;
        end loop;
      end if;
    when 'assignment' then
      if target is not null then select lesson_id into strict parent_id from public.assignments where id=target; end if;
      select course_id into strict course from public.lessons where id=parent_id;
      if not lms_private.can_edit_course(course) then raise insufficient_privilege; end if;
      if target is null then
        insert into public.assignments(course_id,lesson_id,title,instructions,status)
          values(course,parent_id,label_value,coalesce(fields->>'body',''),state) returning id into result;
      else
        update public.assignments set title=label_value,instructions=coalesce(fields->>'body',''),status=state
          where id=target returning id into result;
      end if;
    when 'cover','media','resource' then
      if not lms_private.curriculum_scope(case when operation='cover' then 'programme' else 'lesson' end,parent_id) then
        raise insufficient_privilege;
      end if;
      if operation='resource' and target is not null then
        update public.learning_resources set title=label_value,status=state
          where id=target and lesson_id=parent_id returning id into result;
      else
        bucket:=case operation when 'cover' then 'lms-programme-covers' when 'media' then 'lms-lesson-media' else 'lms-learning-resources' end;
        if key_value is null or split_part(key_value,'/',1)<>parent_id::text
          or key_value !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.](png|jpg|webp|pdf|doc|docx|mp4|webm)$'
          or not exists(select 1 from storage.objects o where o.bucket_id=bucket and o.name=key_value) then raise check_violation; end if;
        case operation
          when 'cover' then
            update public.programmes set cover_key=key_value where id=parent_id returning id into result;
          when 'media' then
            insert into public.lesson_media(lesson_id,object_key,mime_type)
              values(parent_id,key_value,case when key_value like '%.webm' then 'video/webm' else 'video/mp4' end)
              on conflict(lesson_id) do update set object_key=excluded.object_key,mime_type=excluded.mime_type
              returning lesson_id into result;
          else
            insert into public.learning_resources(lesson_id,title,object_key,status) values(parent_id,label_value,key_value,state)
              returning id into result;
        end case;
      end if;
    when 'reorder' then
      perform lms_private.reorder_curriculum(fields->>'area',parent_id,fields->'order');
      result:=parent_id;
    when 'prerequisite' then
      perform lms_private.set_prerequisite(fields->>'area',parent_id,related,coalesce((fields->>'remove')::boolean,false));
      result:=parent_id;
    else raise invalid_parameter_value;
  end case;
  if result is null then raise no_data_found; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
    values(actor,'curriculum.'||operation,'curriculum',result);
  return result;
end;
$$;
create function public.lms_curriculum_write(operation text, fields jsonb) returns uuid
language sql set search_path = '' as $$ select lms_private.curriculum_write($1,$2) $$;

create function lms_private.learning_path(current_enrolment uuid)
returns table (lesson_id uuid,module_title text,lesson_title text,duration_minutes integer,kind public.lesson_kind,
  available boolean,completed boolean,position_seconds integer,last_opened timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id,m.title,l.title,l.duration_minutes,l.kind,
    lms_private.lesson_released(e.enrolment_id,e.cohort_id,l.id),p.completed_at is not null,
    coalesce(p.position_seconds,0),p.updated_at
  from lms_private.active_enrolments() e
  join public.modules m on m.course_id=e.course_id and m.status='published'
  join public.lessons l on l.module_id=m.id and l.status='published'
  left join public.student_progress p on p.enrolment_id=e.enrolment_id and p.lesson_id=l.id
  where e.enrolment_id=current_enrolment
  order by m.position,l.position
$$;
create function public.lms_learning_path(current_enrolment uuid)
returns table (lesson_id uuid,module_title text,lesson_title text,duration_minutes integer,kind public.lesson_kind,
  available boolean,completed boolean,position_seconds integer,last_opened timestamptz)
language sql stable set search_path = '' as $$ select * from lms_private.learning_path($1) $$;

create function lms_private.save_lesson_progress(current_enrolment uuid, target uuid, seconds integer, completed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare course uuid;
begin
  if not lms_private.can_read_lesson(target,current_enrolment) or current_enrolment is null then raise insufficient_privilege; end if;
  if seconds is not null and seconds not between 0 and 86400 then raise check_violation; end if;
  select course_id into strict course from public.lessons where id=target;
  insert into public.student_progress(enrolment_id,lesson_id,course_id,position_seconds,completed_at)
    values(current_enrolment,target,course,coalesce(seconds,0),case when completed then now() end)
    on conflict(enrolment_id,lesson_id) do update set
      position_seconds=coalesce(seconds,public.student_progress.position_seconds),
      completed_at=coalesce(public.student_progress.completed_at,excluded.completed_at);
end;
$$;
create function public.lms_save_lesson_progress(current_enrolment uuid,target uuid,seconds integer default null,completed boolean default false)
returns void language sql set search_path = '' as $$ select lms_private.save_lesson_progress($1,$2,$3,$4) $$;

create function lms_private.submit_learning_work(work_kind text, current_enrolment uuid, target uuid, response jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  assessment public.assessments%rowtype;
  assignment public.assignments%rowtype;
  cohort uuid;
  next_attempt integer;
  submission uuid;
  percentile numeric;
  question_count integer;
begin
  if not lms_private.session_allowed() then raise insufficient_privilege; end if;
  select cohort_id into cohort from public.enrolments where id=current_enrolment and student_id=auth.uid() for update;
  if not found then raise insufficient_privilege; end if;
  if work_kind='quiz' then
    select * into assessment from public.assessments where id=target and status='published' for share;
    if not found or not lms_private.can_read_lesson(assessment.lesson_id,current_enrolment) then raise insufficient_privilege; end if;
    if jsonb_typeof(response) is distinct from 'object' or octet_length(response::text)>50000 then raise invalid_parameter_value; end if;
    select count(*) into question_count from public.quiz_questions where assessment_id=target;
    if question_count=0 or (select count(*) from jsonb_object_keys(response))<>question_count or exists(
      select 1 from public.quiz_questions q where q.assessment_id=target and (
        not exists(select 1 from public.quiz_options o where o.question_id=q.id and o.id::text=response->>q.id::text)
        or not exists(select 1 from public.quiz_answer_keys k where k.question_id=q.id)
      )
    ) then raise check_violation; end if;
    select coalesce(max(attempt_number),0)+1 into next_attempt from public.quiz_attempts
      where assessment_id=target and enrolment_id=current_enrolment;
    if assessment.max_attempts is not null and next_attempt>assessment.max_attempts then raise check_violation; end if;
    insert into public.quiz_attempts(assessment_id,enrolment_id,course_id,attempt_number,status,submitted_at)
      values(target,current_enrolment,assessment.course_id,next_attempt,'graded',now()) returning id into submission;
    insert into public.quiz_responses(attempt_id,assessment_id,question_id,option_id)
      select submission,target,q.id,(response->>q.id::text)::uuid from public.quiz_questions q where q.assessment_id=target;
    select round(100*sum(case when exists(select 1 from public.quiz_answer_keys k where k.question_id=q.id
      and k.option_id::text=response->>q.id::text) then q.points else 0 end)::numeric/sum(q.points),2)
      into percentile from public.quiz_questions q where q.assessment_id=target;
    insert into public.grades(quiz_attempt_id,score_percent,feedback,published_at)
      values(submission,percentile,case when percentile>=assessment.pass_percent then 'Passed' else 'Below the pass mark' end,now());
  elsif work_kind='assignment' then
    select * into assignment from public.assignments where id=target and status='published';
    if not found or not lms_private.can_read_lesson(assignment.lesson_id,current_enrolment) then raise insufficient_privilege; end if;
    if exists(select 1 from public.cohort_assignment_deadlines d where d.cohort_id=cohort and d.assignment_id=target and d.due_at<now()) then
      raise exception 'Assignment deadline has passed' using errcode='23514';
    end if;
    if jsonb_typeof(response) is distinct from 'string' or length(btrim(response #>> '{}')) not between 1 and 20000 then raise check_violation; end if;
    insert into public.assignment_submissions(assignment_id,enrolment_id,course_id,attempt_number,status,notes,submitted_at)
      values(target,current_enrolment,assignment.course_id,1,'submitted',response #>> '{}',now())
      returning id into submission;
  else raise invalid_parameter_value;
  end if;
  return submission;
end;
$$;
create function public.lms_submit_learning_work(work_kind text,current_enrolment uuid,target uuid,response jsonb)
returns uuid language sql set search_path = '' as $$ select lms_private.submit_learning_work($1,$2,$3,$4) $$;

create function lms_private.editor_answer_keys(target uuid)
returns table (question_id uuid, option_id uuid)
language sql stable security definer set search_path = '' as $$
  select k.question_id,k.option_id from public.quiz_answer_keys k join public.quiz_questions q on q.id=k.question_id
  join public.assessments a on a.id=q.assessment_id where a.id=target and lms_private.can_edit_course(a.course_id)
$$;
create function public.lms_editor_answer_keys(target uuid)
returns table(question_id uuid,option_id uuid)
language sql stable set search_path = '' as $$ select * from lms_private.editor_answer_keys($1) $$;

-- Expose only narrowly scoped invoker wrappers through the Data API.
revoke all on function lms_private.reorder_curriculum(text,uuid,jsonb),lms_private.set_prerequisite(text,uuid,uuid,boolean)
from public,anon,authenticated;
revoke all on function lms_private.curriculum_scope(text,uuid),public.lms_curriculum_scope(text,uuid),
  lms_private.curriculum_write(text,jsonb),public.lms_curriculum_write(text,jsonb),
  lms_private.learning_path(uuid),public.lms_learning_path(uuid),
  lms_private.save_lesson_progress(uuid,uuid,integer,boolean),public.lms_save_lesson_progress(uuid,uuid,integer,boolean),
  lms_private.submit_learning_work(text,uuid,uuid,jsonb),public.lms_submit_learning_work(text,uuid,uuid,jsonb),
  lms_private.editor_answer_keys(uuid),public.lms_editor_answer_keys(uuid)
from public,anon,authenticated;
grant execute on function lms_private.curriculum_scope(text,uuid),public.lms_curriculum_scope(text,uuid),
  lms_private.curriculum_write(text,jsonb),public.lms_curriculum_write(text,jsonb),
  lms_private.learning_path(uuid),public.lms_learning_path(uuid),
  lms_private.save_lesson_progress(uuid,uuid,integer,boolean),public.lms_save_lesson_progress(uuid,uuid,integer,boolean),
  lms_private.submit_learning_work(text,uuid,uuid,jsonb),public.lms_submit_learning_work(text,uuid,uuid,jsonb),
  lms_private.editor_answer_keys(uuid),public.lms_editor_answer_keys(uuid)
to authenticated;

create or replace function lms_private.invitation_eligibility(target uuid)
returns table (learner uuid, registered_email text, has_password boolean)
language sql stable set search_path = '' as $$
  select e.student_id,u.email::text,(coalesce(u.encrypted_password,'')<>'' or u.email_confirmed_at is not null)
  from public.enrolments e join public.profiles p on p.id=e.student_id
  join auth.users u on u.id=e.student_id join public.access_entitlements a on a.enrolment_id=e.id
  join public.offerings o on o.id=e.offering_id left join public.cohorts h on h.id=e.cohort_id
  where e.id=target and e.status='approved' and e.approved_at<=now() and p.suspended_at is null
    and a.status='active' and a.starts_at<=now() and (a.expires_at is null or a.expires_at>now())
    and o.status='published' and lms_private.course_published(e.course_id) and (h.id is null or h.status='published')
    and u.email is not null and not coalesce(u.is_anonymous,false)
$$;

create function lms_private.clear_course_instructor_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role_code='instructor' then
    delete from public.course_instructors where instructor_id=old.user_id;
    delete from public.programme_instructors where instructor_id=old.user_id;
  end if;
  return old;
end;
$$;
create trigger revoke_course_assignment after delete on public.user_roles
for each row execute function lms_private.clear_course_instructor_assignment();

-- This consumes verified internal payment state. No browser or provider event
-- handler gets to approve a manual offering or create an entitlement directly.
create function lms_private.auto_approve_order(paid_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if paid_order is null or not exists(
    select 1 from public.orders o join public.payments p on p.order_id=o.id
    where o.id=paid_order and o.status='confirmed' and p.status='succeeded'
      and p.currency=o.currency and p.amount_minor>=o.total_minor
  ) then return; end if;
  with approved as (
    update public.enrolments e set status='approved',approved_at=now()
    from public.offerings o,public.profiles p
    where e.order_id=paid_order and e.status='pending' and not e.manual_approval_required
      and e.offering_id=o.id and o.status='published' and lms_private.course_published(e.course_id)
      and p.id=e.student_id and p.suspended_at is null
      and (e.cohort_id is null or exists(select 1 from public.cohorts c where c.id=e.cohort_id and c.status='published'))
    returning e.id
  ), entitlements as (
    insert into public.access_entitlements(enrolment_id,status)
      select id,'active' from approved
    on conflict(enrolment_id) do update set status='active',starts_at=now(),expires_at=null
    returning enrolment_id
  )
  insert into public.audit_logs(action,entity_type,entity_id)
  select 'enrolment.auto_approved','enrolment',enrolment_id from entitlements;
end;
$$;
create function lms_private.maybe_approve_paid_enrolment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name='orders' then perform lms_private.auto_approve_order(new.id);
  else perform lms_private.auto_approve_order(new.order_id);
  end if;
  return new;
end;
$$;
create trigger auto_approval_payment after insert or update of status,amount_minor on public.payments
for each row execute function lms_private.maybe_approve_paid_enrolment();
create trigger auto_approval_order after update of status on public.orders
for each row execute function lms_private.maybe_approve_paid_enrolment();
create trigger auto_approval_enrolment after insert on public.enrolments
for each row execute function lms_private.maybe_approve_paid_enrolment();
revoke all on function lms_private.clear_course_instructor_assignment(),lms_private.auto_approve_order(uuid),
  lms_private.maybe_approve_paid_enrolment() from public,anon,authenticated;

commit;
