begin;

alter table public.cohort_schedule_items add column description text not null default '' check (length(description)<=4000),
  add column instructor_id uuid references public.profiles(id), add column join_enabled boolean not null default true,
  add column cancelled_at timestamptz, add column has_attendee_link boolean generated always as (join_url is not null) stored;
alter table public.zoom_recordings add column title text not null default 'Class recording' check(length(title) between 1 and 150),
  add column lesson_id uuid references public.lessons(id);
alter table public.live_classes add column auto_publish boolean not null default false;

-- Preserve older attendee URLs that are already safe. Remove legacy host URLs before creating the constraint.
update public.cohort_schedule_items set join_url=null
where join_url is not null and join_url !~ '^https://([a-z0-9-]+[.])*zoom[.](us|gov)/j/[0-9]{6,15}([?]pwd=[A-Za-z0-9_%.~-]+)?$';
alter table public.cohort_schedule_items add constraint zoom_attendee_only check (
  join_url ~ '^https://([a-z0-9-]+[.])*zoom[.](us|gov)/j/[0-9]{6,15}([?]pwd=[A-Za-z0-9_%.~-]+)?$'
);
revoke select on public.cohort_schedule_items from authenticated;
grant select (id,cohort_id,lesson_id,title,kind,starts_at,ends_at,status,created_at,updated_at,description,instructor_id,join_enabled,cancelled_at,has_attendee_link)
  on public.cohort_schedule_items to authenticated;
grant select (title,lesson_id) on public.zoom_recordings to authenticated;

create table lms_private.zoom_jobs (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.live_classes(id),
  kind text not null check(kind in ('create','associate','sync','cancel','scan','recording')),
  recording_id uuid unique references public.zoom_recordings(id),
  zoom_instance text,
  zoom_file text,
  requested_meeting text,
  bunny_guid uuid,
  allocation_started boolean not null default false,
  stage text not null default 'queued' check(stage in ('queued','working','processing','failed','done','review')),
  attempts integer not null default 0,
  next_attempt timestamptz not null default now(),
  lease uuid,
  lease_until timestamptz,
  problem text,
  created_at timestamptz not null default now(),
  check((kind='recording')=(recording_id is not null))
);
create index zoom_jobs_due on lms_private.zoom_jobs(next_attempt)
 where stage in ('queued','working','processing');
create unique index zoom_one_meeting_operation on lms_private.zoom_jobs(class_id)
 where kind<>'recording' and stage in ('queued','working');

create function lms_private.zoom_join(target uuid, staff_view boolean)
returns text language sql stable security definer set search_path='' as $$
  select s.join_url from public.cohort_schedule_items s
  where s.id=target and lms_private.session_allowed() and (
    (staff_view and lms_private.can_edit_cohort(s.cohort_id))
    or (not staff_view and s.status='published' and s.join_enabled and s.cancelled_at is null and s.kind in ('session','workshop')
      and now() between s.starts_at-interval '20 minutes' and coalesce(s.ends_at,s.starts_at+interval '2 hours')
      and exists (select 1 from lms_private.active_enrolments() e where e.cohort_id=s.cohort_id
        and lms_private.course_published(e.course_id)
        and (s.lesson_id is null or lms_private.can_read_lesson(s.lesson_id,e.enrolment_id))))
  )
$$;
create function public.lms_zoom_join(target uuid,staff_view boolean default false)
returns text language sql stable set search_path='' as $$ select lms_private.zoom_join($1,$2) $$;

create function lms_private.schedule_instructors(target uuid)
returns table(schedule_id uuid,instructor text)
language sql stable security definer set search_path='' as $$
  select s.id,p.display_name from public.cohort_schedule_items s
  join public.cohort_instructors ci on ci.cohort_id=s.cohort_id and (s.instructor_id is null or s.instructor_id=ci.instructor_id)
  join public.profiles p on p.id=ci.instructor_id and p.suspended_at is null
  where s.cohort_id=target and lms_private.session_allowed() and lms_private.can_read_schedule(s.id)
$$;
create function public.lms_schedule_instructors(target uuid)
returns table(schedule_id uuid,instructor text)
language sql stable set search_path='' as $$ select * from lms_private.schedule_instructors($1) $$;

create function lms_private.zoom_visible_recording(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select lms_private.session_allowed() and exists(
    select 1 from public.zoom_recordings r join public.live_classes c on c.id=r.live_class_id
    join public.cohort_schedule_items s on s.id=c.schedule_item_id
    where r.id=target and (
      lms_private.can_edit_cohort(c.cohort_id) or
      (s.cancelled_at is null and s.status='published' and r.status='ready' and r.released_at<=now() and
        exists(select 1 from lms_private.active_enrolments() e where e.cohort_id=c.cohort_id
          and lms_private.course_published(e.course_id) and (r.lesson_id is null or lms_private.can_read_lesson(r.lesson_id,e.enrolment_id))))
    )
  )
$$;
alter policy recordings_read on public.zoom_recordings using(lms_private.zoom_visible_recording(id));

create function lms_private.zoom_workspace(target uuid)
returns table(class_id uuid,meeting_id text,auto_publish boolean,job_state text,problem text)
language sql stable security definer set search_path='' as $$
  select c.id,x.zoom_meeting_id,c.auto_publish,j.stage,j.problem from public.cohort_schedule_items s
  left join public.live_classes c on c.schedule_item_id=s.id
  left join public.live_class_connections x on x.live_class_id=c.id
  left join lateral (select stage,problem from lms_private.zoom_jobs where zoom_jobs.class_id=c.id and kind<>'recording'
    order by created_at desc,id desc limit 1) j on true
  where s.id=target and lms_private.can_edit_cohort(s.cohort_id)
$$;
create function public.lms_zoom_workspace(target uuid)
returns table(class_id uuid,meeting_id text,auto_publish boolean,job_state text,problem text)
language sql stable set search_path='' as $$ select * from lms_private.zoom_workspace($1) $$;

create function lms_private.zoom_recording_jobs(target uuid)
returns table(recording_id uuid,stage text,problem text)
language sql stable security definer set search_path='' as $$
  select j.recording_id,j.stage,j.problem from lms_private.zoom_jobs j join public.live_classes c on c.id=j.class_id
  where c.schedule_item_id=target and j.kind='recording' and lms_private.can_edit_cohort(c.cohort_id)
$$;
create function public.lms_zoom_recording_jobs(target uuid)
returns table(recording_id uuid,stage text,problem text)
language sql stable set search_path='' as $$ select * from lms_private.zoom_recording_jobs($1) $$;

create function lms_private.zoom_manage(target uuid,operation text,fields jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare s public.cohort_schedule_items%rowtype; c public.live_classes%rowtype; r public.zoom_recordings%rowtype;
  result uuid; related uuid; meeting text;
begin
  select * into strict s from public.cohort_schedule_items where id=target for update;
  if not lms_private.can_edit_cohort(s.cohort_id) or s.kind not in ('session','workshop') then raise insufficient_privilege; end if;
  insert into public.live_classes(schedule_item_id,cohort_id) values(s.id,s.cohort_id) on conflict(schedule_item_id) do nothing;
  select * into strict c from public.live_classes where schedule_item_id=s.id for update;
  select zoom_meeting_id into meeting from public.live_class_connections where live_class_id=c.id;
  if operation='details' then
    related:=nullif(fields->>'instructor','')::uuid;
    if related is not null and not exists(select 1 from public.cohort_instructors where cohort_id=s.cohort_id and instructor_id=related)
      then raise check_violation; end if;
    update public.cohort_schedule_items set description=coalesce(fields->>'description',''),instructor_id=related,
      join_enabled=coalesce((fields->>'join_enabled')::boolean,false) where id=s.id;
    if fields ? 'auto_publish' then
      if not lms_private.has_permission('catalogue.manage') then raise insufficient_privilege; end if;
      update public.live_classes set auto_publish=(fields->>'auto_publish')::boolean where id=c.id;
    end if;
    result:=c.id;
  elsif operation in ('create','associate','sync','cancel','scan') then
    if operation<>'cancel' and s.cancelled_at is not null then raise check_violation; end if;
    if operation='create' and (meeting is not null or s.starts_at<=now()
      or exists(select 1 from lms_private.zoom_jobs j where j.class_id=c.id and j.kind='create' and j.stage='review'))
      then raise check_violation; end if;
    if operation='associate' and (meeting is not null or coalesce(fields->>'meeting','') !~ '^[0-9]{9,15}$') then raise check_violation; end if;
    if operation='scan' and meeting is null then raise check_violation; end if;
    if operation='sync' and (meeting is null or s.starts_at<=now()) then raise check_violation; end if;
    if operation='cancel' then
      update public.cohort_schedule_items set cancelled_at=coalesce(cancelled_at,now()), join_enabled=false where id=s.id;
      update lms_private.zoom_jobs set stage='failed',problem='class_cancelled'
        where class_id=c.id and kind<>'recording' and kind<>'cancel' and stage='queued';
      if exists(select 1 from lms_private.zoom_jobs j where j.class_id=c.id and j.kind<>'recording' and j.stage in ('queued','working')) then
        insert into public.audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),'zoom.cancel','live_class',c.id);
        return c.id;
      end if;
    end if;
    if operation='cancel' and meeting is null then result:=c.id;
    else
      insert into lms_private.zoom_jobs(class_id,kind,requested_meeting) values(c.id,operation,fields->>'meeting')
      on conflict (class_id) where kind<>'recording' and stage in ('queued','working') do nothing returning id into result;
      if result is null then raise check_violation; end if;
    end if;
  elsif operation in ('recording_edit','publish','unpublish','retry') then
    if not lms_private.has_permission('catalogue.manage') then raise insufficient_privilege; end if;
    select * into strict r from public.zoom_recordings where id=(fields->>'recording')::uuid and live_class_id=c.id for update;
    result:=r.id;
    if operation='recording_edit' then
      related:=nullif(fields->>'lesson','')::uuid;
      if related is not null and not exists(select 1 from public.lessons l join public.cohorts h on h.course_id=l.course_id
        where l.id=related and h.id=s.cohort_id and l.kind in ('recording','live')) then raise check_violation; end if;
      update public.zoom_recordings set title=btrim(fields->>'title'),lesson_id=related where id=r.id;
    elsif operation='publish' then
      if r.status<>'ready' or s.status<>'published' or s.cancelled_at is not null then raise check_violation; end if;
      update public.zoom_recordings set released_at=coalesce(released_at,now()) where id=r.id;
    elsif operation='unpublish' then
      update public.zoom_recordings set released_at=null where id=r.id;
    else
      update lms_private.zoom_jobs set stage='queued',attempts=0,next_attempt=now(),problem=null,lease=null,lease_until=null
        where recording_id=r.id and stage='failed' and (not allocation_started or bunny_guid is not null);
      if not found then raise check_violation; end if;
      update public.zoom_recordings set status='pending',released_at=null where id=r.id;
    end if;
  else raise invalid_parameter_value;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),'zoom.'||operation,'live_class',c.id);
  return result;
end;
$$;
create function public.lms_zoom_manage(target uuid,operation text,fields jsonb)
returns uuid language sql set search_path='' as $$ select lms_private.zoom_manage($1,$2,$3) $$;
revoke all on function public.lms_zoom_join(uuid,boolean),lms_private.zoom_join(uuid,boolean), public.lms_schedule_instructors(uuid),
  lms_private.schedule_instructors(uuid),lms_private.zoom_visible_recording(uuid),public.lms_zoom_workspace(uuid),lms_private.zoom_workspace(uuid),
  public.lms_zoom_recording_jobs(uuid),lms_private.zoom_recording_jobs(uuid),public.lms_zoom_manage(uuid,text,jsonb),
  lms_private.zoom_manage(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.lms_zoom_join(uuid,boolean),lms_private.zoom_join(uuid,boolean), public.lms_schedule_instructors(uuid),
  lms_private.schedule_instructors(uuid),lms_private.zoom_visible_recording(uuid),public.lms_zoom_workspace(uuid),lms_private.zoom_workspace(uuid),
  public.lms_zoom_recording_jobs(uuid),lms_private.zoom_recording_jobs(uuid),public.lms_zoom_manage(uuid,text,jsonb),
  lms_private.zoom_manage(uuid,text,jsonb) to authenticated;

create function lms_private.zoom_schedule_sync() returns trigger
language plpgsql security definer set search_path='' as $$
declare c uuid;
begin
  select lc.id into c from public.live_classes lc join public.live_class_connections x on x.live_class_id=lc.id
    where lc.schedule_item_id=new.id;
  if c is not null and new.cancelled_at is null and new.starts_at>now()
    and (new.title,new.starts_at,new.ends_at,new.description) is distinct from (old.title,old.starts_at,old.ends_at,old.description)
  then
    if exists(select 1 from lms_private.zoom_jobs j where j.class_id=c and j.kind<>'recording' and j.stage='working') then
      raise exception 'Zoom is synchronising this meeting' using errcode='23514';
    end if;
    insert into lms_private.zoom_jobs(class_id,kind) values(c,'sync')
      on conflict(class_id) where kind<>'recording' and stage in ('queued','working') do nothing;
  end if;
  return new;
end;
$$;
revoke all on function lms_private.zoom_schedule_sync() from public,anon,authenticated;
create trigger zoom_schedule_sync after update of title,starts_at,ends_at,description on public.cohort_schedule_items
  for each row execute function lms_private.zoom_schedule_sync();

create function lms_private.zoom_protect_attendee() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null and old.join_url is distinct from new.join_url and exists(
    select 1 from public.live_classes lc join public.live_class_connections x on x.live_class_id=lc.id where lc.schedule_item_id=new.id)
  then new.join_url:=old.join_url; end if;
  return new;
end;
$$;
revoke all on function lms_private.zoom_protect_attendee() from public,anon,authenticated;
create trigger zoom_protect_attendee before update of join_url on public.cohort_schedule_items
  for each row execute function lms_private.zoom_protect_attendee();

create function lms_private.zoom_enqueue_recordings(meeting text,instance text,files jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare c uuid; file text; recording uuid; total integer:=0; label text;
begin
  if meeting !~ '^[0-9]{9,15}$' or coalesce(length(instance),0) not between 8 and 120
    or jsonb_typeof(files) is distinct from 'array' or jsonb_array_length(files)>100 then raise invalid_parameter_value; end if;
  select x.live_class_id,s.title into c,label from public.live_class_connections x join public.live_classes lc on lc.id=x.live_class_id
    join public.cohort_schedule_items s on s.id=lc.schedule_item_id
    where x.zoom_meeting_id=meeting and s.cancelled_at is null;
  if c is null then return 0; end if;
  for file in select value from jsonb_array_elements_text(files) loop
    if file !~ '^[A-Za-z0-9_-]{8,120}$' then continue; end if;
    insert into public.zoom_recordings(live_class_id,zoom_recording_id,title)
      values(c,file,left(label,140)||' recording') on conflict(zoom_recording_id) do nothing returning id into recording;
    if recording is not null then
      insert into lms_private.zoom_jobs(class_id,kind,recording_id,zoom_instance,zoom_file)
        values(c,'recording',recording,instance,file);
      total:=total+1;
    end if;
  end loop;
  return total;
end;
$$;
create function public.lms_zoom_enqueue_recordings(meeting text,instance text,files jsonb)
returns integer language sql set search_path='' as $$ select lms_private.zoom_enqueue_recordings($1,$2,$3) $$;

create function lms_private.zoom_claim()
returns table (id uuid,lease uuid,kind text,stage text,attempts integer,bunny_guid uuid,allocation_started boolean,
  zoom_instance text,zoom_file text,meeting text,title text,description text,starts_at timestamptz,ends_at timestamptz)
language sql security definer set search_path='' as $$
  with candidate as (
    select j.id,j.stage from lms_private.zoom_jobs j
    where j.stage in ('queued','processing','working') and j.next_attempt<=now() and (j.lease_until is null or j.lease_until<=now())
    order by j.next_attempt,j.id for update skip locked limit 1
  ), leased as (
    update lms_private.zoom_jobs j set stage='working',lease=gen_random_uuid(),lease_until=now()+interval '50 minutes',
      attempts=case when candidate.stage='processing' then j.attempts else j.attempts+1 end
    from candidate where j.id=candidate.id returning j.*,candidate.stage as previous_stage
  )
  select j.id,j.lease,j.kind,j.previous_stage,j.attempts,j.bunny_guid,j.allocation_started,j.zoom_instance,j.zoom_file,
    coalesce(j.requested_meeting,x.zoom_meeting_id),s.title,s.description,s.starts_at,s.ends_at
  from leased j join public.live_classes lc on lc.id=j.class_id join public.cohort_schedule_items s on s.id=lc.schedule_item_id
  left join public.live_class_connections x on x.live_class_id=j.class_id
$$;
create function public.lms_zoom_claim()
returns table(id uuid,lease uuid,kind text,stage text,attempts integer,bunny_guid uuid,allocation_started boolean,
  zoom_instance text,zoom_file text,meeting text,title text,description text,starts_at timestamptz,ends_at timestamptz)
language sql set search_path='' as $$ select * from lms_private.zoom_claim() $$;

create function lms_private.zoom_finish(target uuid,ticket uuid,operation text,fields jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare j lms_private.zoom_jobs%rowtype; c public.live_classes%rowtype; s public.cohort_schedule_items%rowtype;
  result uuid; guid uuid; hosting_provider text; result_problem text; state text; meeting text; duration integer;
begin
  select class.* into c from public.live_classes class join lms_private.zoom_jobs job on job.class_id=class.id
    where job.id=target and job.lease=ticket and job.lease_until>now() and job.stage='working';
  if not found then return false; end if;
  select * into strict s from public.cohort_schedule_items where id=c.schedule_item_id for update;
  select * into j from lms_private.zoom_jobs where id=target and lease=ticket and lease_until>now() and stage='working' for update;
  if not found then return false; end if;
  if operation='allocation' then
    if j.allocation_started then return false; end if;
    update lms_private.zoom_jobs set allocation_started=true where id=j.id;
    return true;
  elsif operation='asset' and j.kind='recording' then
    guid:=(fields->>'guid')::uuid;
    if guid is null or (j.bunny_guid is not null and j.bunny_guid<>guid) then raise check_violation; end if;
    update lms_private.zoom_jobs set bunny_guid=guid where id=j.id;
    return true;
  elsif operation='meeting_ready' and j.kind in ('create','associate','sync') then
    meeting:=fields->>'meeting';
    if coalesce(meeting,'') !~ '^[0-9]{9,15}$' or fields->>'join_url' is null then raise check_violation; end if;
    insert into public.live_class_connections(live_class_id,zoom_meeting_id) values(c.id,meeting)
      on conflict(live_class_id) do update set zoom_meeting_id=excluded.zoom_meeting_id;
    update public.cohort_schedule_items set join_url=fields->>'join_url' where id=s.id and cancelled_at is null;
    state:='done';
  elsif operation='scan_done' and j.kind='scan' then
    state:='done';
  elsif operation='cancelled' and j.kind='cancel' then
    update public.cohort_schedule_items set join_url=null where id=s.id;
    state:='done';
  elsif operation='processing' and j.kind='recording' and j.bunny_guid is not null then
    if j.created_at<now()-interval '3 days' then
      state:='failed'; result_problem:='processing_timeout';
      update public.zoom_recordings set status='failed' where id=j.recording_id;
    else
      state:='processing';
      update public.zoom_recordings set status='processing' where id=j.recording_id;
    end if;
  elsif operation='ready' and j.kind='recording' and j.bunny_guid is not null then
    hosting_provider:=fields->>'provider';
    duration:=nullif(fields->>'duration','')::integer;
    if hosting_provider !~ '^bunny-stream:[0-9]+$' then raise check_violation; end if;
    insert into public.video_assets(provider,provider_asset_id,status,duration_seconds)
      values(hosting_provider,j.bunny_guid::text,'ready',duration)
      on conflict(provider,provider_asset_id) do update set status='ready',duration_seconds=excluded.duration_seconds returning id into result;
    update public.zoom_recordings set video_asset_id=result,status='ready',
      released_at=case when c.auto_publish and s.status='published' and s.cancelled_at is null then now() end where id=j.recording_id;
    state:='done';
  elsif operation in ('retry','failed','review') then
    state:=case when operation='retry' and j.attempts<6 then 'queued'
      when operation='review' then 'review' else 'failed' end;
    result_problem:=left(coalesce(fields->>'code','provider_error'),80);
    if state in ('failed','review') and j.recording_id is not null then
      update public.zoom_recordings set status='failed' where id=j.recording_id;
    end if;
  else raise invalid_parameter_value;
  end if;
  update lms_private.zoom_jobs set stage=state,problem=result_problem,lease=null,lease_until=null,
    next_attempt=now()+make_interval(mins=>case when state='processing' then 3 else least(360,(2^least(j.attempts,8))::int) end)
    where id=j.id;
  if j.kind in ('create','associate','sync','scan') and exists(
      select 1 from public.cohort_schedule_items current_class join public.live_class_connections x on x.live_class_id=c.id
      where current_class.id=s.id and current_class.cancelled_at is not null
    ) then
    insert into lms_private.zoom_jobs(class_id,kind) values(c.id,'cancel')
      on conflict(class_id) where kind<>'recording' and stage in ('queued','working') do nothing;
  end if;
  return true;
end;
$$;
create function public.lms_zoom_finish(target uuid,ticket uuid,operation text,fields jsonb)
returns boolean language sql set search_path='' as $$ select lms_private.zoom_finish($1,$2,$3,$4) $$;

create function lms_private.zoom_manual_registration(actor uuid,target uuid,title text,provider text,guid uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare s public.cohort_schedule_items%rowtype; c uuid; asset uuid; recording uuid;
begin
  if not exists(select 1 from public.profiles p join public.user_roles r on r.user_id=p.id
    where p.id=actor and p.suspended_at is null and r.role_code in ('admin','super_admin')) then raise insufficient_privilege; end if;
  select * into strict s from public.cohort_schedule_items where id=target and kind in ('session','workshop');
  if s.cancelled_at is not null or provider !~ '^bunny-stream:[0-9]+$' then raise check_violation; end if;
  insert into public.live_classes(schedule_item_id,cohort_id) values(s.id,s.cohort_id) on conflict(schedule_item_id) do nothing;
  select id into strict c from public.live_classes where schedule_item_id=s.id;
  insert into public.video_assets(provider,provider_asset_id) values(provider,guid::text) returning id into asset;
  insert into public.zoom_recordings(live_class_id,video_asset_id,zoom_recording_id,title)
    values(c,asset,'manual:'||guid,btrim(title)) returning id into recording;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id) values(actor,'zoom.manual_upload','zoom_recording',recording);
  return recording;
end;
$$;
create function public.lms_zoom_manual_registration(actor uuid,target uuid,title text,provider text,guid uuid)
returns uuid language sql set search_path='' as $$ select lms_private.zoom_manual_registration($1,$2,$3,$4,$5) $$;

revoke all on function public.lms_zoom_enqueue_recordings(text,text,jsonb),lms_private.zoom_enqueue_recordings(text,text,jsonb),
  public.lms_zoom_claim(),lms_private.zoom_claim(), public.lms_zoom_finish(uuid,uuid,text,jsonb),lms_private.zoom_finish(uuid,uuid,text,jsonb),
  public.lms_zoom_manual_registration(uuid,uuid,text,text,uuid),lms_private.zoom_manual_registration(uuid,uuid,text,text,uuid)
  from public,anon,authenticated;
grant execute on function public.lms_zoom_enqueue_recordings(text,text,jsonb),lms_private.zoom_enqueue_recordings(text,text,jsonb),
  public.lms_zoom_claim(),lms_private.zoom_claim(), public.lms_zoom_finish(uuid,uuid,text,jsonb),lms_private.zoom_finish(uuid,uuid,text,jsonb),
  public.lms_zoom_manual_registration(uuid,uuid,text,text,uuid),lms_private.zoom_manual_registration(uuid,uuid,text,text,uuid) to service_role;
create or replace function lms_private.collect_learning_notices() returns void
language plpgsql security definer set search_path='' as $$
declare item record;
begin
  for item in
    with members as materialized (
      select e.* from public.enrolments e join public.access_entitlements x on x.enrolment_id=e.id
      join public.profiles p on p.id=e.student_id join public.offerings o on o.id=e.offering_id
      left join public.cohorts h on h.id=e.cohort_id
      where p.suspended_at is null and e.status='approved' and e.approved_at<=now()
        and x.status='active' and x.starts_at<=now() and (x.expires_at is null or x.expires_at>now())
        and o.status='published' and (e.cohort_id is null or h.status='published')
        and lms_private.course_published(e.course_id)
    ), events as (
      select e.student_id,'announcement' as kind,'announcement:'||a.id as key,a.title as heading,'/notifications' as link
      from members e join public.announcements a on (a.programme_id is null and a.cohort_id is null)
        or a.cohort_id=e.cohort_id or a.programme_id=lms_private.enrolment_programme(e.id)
      where a.status='published' and a.publishes_at between now()-interval '7 days' and now()
      union
      select e.student_id,'class_reminder','class:'||c.id||':'||extract(epoch from c.starts_at),c.title,'/student/calendar'
      from members e join public.cohort_schedule_items c on e.cohort_id=c.cohort_id
      where c.status='published' and c.cancelled_at is null and c.kind in ('session','workshop') and c.starts_at between now() and now()+interval '24 hours'
      union
      select e.student_id,'assignment_reminder','assignment:'||a.id||':'||e.id||':'||extract(epoch from coalesce(latest.resubmit_until,d.due_at,a.due_at)),a.title,
        '/learn/'||a.lesson_id||'?enrolment='||e.id
      from members e join public.assignments a on a.course_id=e.course_id
      join public.lessons l on l.id=a.lesson_id and l.status='published' join public.modules m on m.id=l.module_id and m.status='published'
      left join public.cohort_assignment_deadlines d on d.assignment_id=a.id and d.cohort_id=e.cohort_id
      left join lateral (select z.id,z.resubmit_until from public.assignment_submissions z
        where z.assignment_id=a.id and z.enrolment_id=e.id and z.status<>'draft'
        order by z.attempt_number desc limit 1) latest on true
      where a.status='published' and coalesce(latest.resubmit_until,d.due_at,a.due_at) between now() and now()+interval '24 hours'
        and lms_private.lesson_released(e.id,e.cohort_id,l.id) and (latest.id is null or latest.resubmit_until is not null)
      union
      select e.student_id,'recording_available','recording:'||r.id,r.title,'/student/recordings/'||r.id
      from members e join public.live_classes c on c.cohort_id=e.cohort_id
      join public.cohort_schedule_items s on s.id=c.schedule_item_id and s.status='published'
      join public.zoom_recordings r on r.live_class_id=c.id
      where r.status='ready' and s.cancelled_at is null and
        (r.lesson_id is null or exists(select 1 from public.lessons l join public.modules m on m.id=l.module_id
          where l.id=r.lesson_id and l.status='published' and m.status='published'
            and lms_private.lesson_released(e.id,e.cohort_id,l.id))) and r.released_at between now()-interval '7 days' and now()
      union
      select e.student_id,'recording_available','lesson-recording:'||l.id,l.title,'/learn/'||l.id||'?enrolment='||e.id
      from members e join public.lessons l on l.course_id=e.course_id and l.status='published' and l.kind='recording'
      join public.modules m on m.id=l.module_id and m.status='published'
      where lms_private.lesson_released(e.id,e.cohort_id,l.id)
        and l.updated_at>=now()-interval '7 days'
        and exists(select 1 from public.lesson_videos lv join public.video_assets v on v.id=lv.video_asset_id
          where lv.lesson_id=l.id and v.status='ready')
    )
    select e.* from events e left join public.notification_preferences p on p.user_id=e.student_id
    where not (e.kind='announcement' and p.announcements is false)
      and not (e.kind in ('class_reminder','assignment_reminder') and p.reminders is false)
      and not exists(select 1 from public.notifications n where n.recipient_id=e.student_id and n.event_key=e.key)
    order by e.key,e.student_id limit 500
  loop
    perform lms_private.queue_communication(item.student_id,item.kind,item.key,item.heading,item.link);
  end loop;
end;
$$;

commit;
