begin;

alter table public.notifications add column event_key text, add column action_path text;
create unique index notification_event_recipient on public.notifications(recipient_id,event_key);
create index notifications_unread on public.notifications(recipient_id,created_at desc) where read_at is null;
create table public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  reminders boolean not null default true,
  announcements boolean not null default true,
  learning_email boolean not null default false
);
alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from anon,authenticated;
grant select,insert,update on public.notification_preferences to authenticated;
create policy notification_preferences_owner on public.notification_preferences for all to authenticated
  using (user_id=auth.uid() and lms_private.session_allowed())
  with check (user_id=auth.uid() and lms_private.session_allowed());

alter table public.announcements add column programme_id uuid references public.programmes(id);
alter table public.announcements add constraint announcement_audience check (num_nonnulls(programme_id,cohort_id)<=1);

-- Internal jobs hold render inputs, never invitation/recovery links or assessment content.
create table lms_private.communication_jobs (
  id uuid primary key references public.email_delivery_logs(id) on delete cascade,
  title text not null,
  action_path text not null,
  order_id uuid references public.checkout_orders(order_id),
  next_attempt_at timestamptz not null default now(),
  first_attempt_at timestamptz,
  lease uuid,
  lease_until timestamptz
);
create index communication_jobs_due on lms_private.communication_jobs(next_attempt_at);

create function lms_private.queue_communication(recipient uuid, kind text, identifier text, title text, action_path text,
  order_id uuid default null, essential boolean default false, in_app boolean default true, email_allowed boolean default true)
returns void language plpgsql security definer set search_path='' as $$
declare notification uuid; delivery uuid; prefs public.notification_preferences%rowtype;
begin
  select * into prefs from public.notification_preferences where user_id=recipient;
  if recipient is null and order_id is null then return; end if;
  if recipient is not null and not exists(select 1 from public.profiles where id=recipient and suspended_at is null) then return; end if;
  if (kind in ('class_reminder','assignment_reminder') and prefs.reminders is false)
    or (kind='announcement' and prefs.announcements is false) then return; end if;
  if recipient is not null and in_app then
    insert into public.notifications(recipient_id,kind,message,event_key,action_path)
      values(recipient,kind,left(title,300),identifier,action_path) on conflict(recipient_id,event_key) do nothing returning id into notification;
  end if;
  if email_allowed and (essential or prefs.learning_email is true) then
    insert into public.email_delivery_logs(recipient_id,notification_id,template,idempotency_key)
      values(recipient,notification,kind,'academy:'||identifier||':'||coalesce(recipient::text,order_id::text))
      on conflict(idempotency_key) do nothing returning id into delivery;
    if delivery is not null then
      insert into lms_private.communication_jobs(id,title,action_path,order_id) values(delivery,left(title,300),action_path,order_id);
    end if;
  end if;
end;
$$;
revoke all on function lms_private.queue_communication(uuid,text,text,text,text,uuid,boolean,boolean,boolean) from public,anon,authenticated;

create function lms_private.delivery_events() returns trigger
language plpgsql security definer set search_path='' as $$
declare learner uuid; target uuid; message text; account_state text;
begin
  if tg_table_name='checkout_orders' then
    if new.checkout_state='paid' and old.checkout_state not in ('paid','partially_refunded','refunded','disputed','dispute_lost') then
      perform lms_private.queue_communication(null,'payment_confirmed','payment:'||new.order_id,new.programme_title,'/sign-in',new.order_id,true,false);
      if new.manual_approval then
        perform lms_private.queue_communication(null,'enrolment_pending','pending:'||new.order_id,new.programme_title,'/sign-in',new.order_id,true,false);
        if exists(select 1 from public.orders where id=new.order_id and student_id is null) then
          for learner in select distinct user_id from public.user_roles where role_code in ('admin','super_admin') loop
            perform lms_private.queue_communication(learner,'admin_review','payment-review:'||new.order_id,
              'Verified order awaiting review','/admin/payments');
          end loop;
        end if;
      end if;
    end if;
  elsif tg_table_name='enrolments' then
    account_state:=case when tg_op='UPDATE' then old.status::text else '' end;
    if new.status='approved' and account_state<>'approved' then
      -- Approval stays in app. The administrator still decides when to send the access invitation.
      perform lms_private.queue_communication(new.student_id,'enrolment_approved','approved:'||new.id,
        'Your enrolment has been approved','/student',null,false,true,false);
    end if;
  elsif tg_table_name='grades' then
    if new.published_at is null or (tg_op='UPDATE' and (old.score_percent,old.feedback,old.published_at is null)
      is not distinct from (new.score_percent,new.feedback,new.published_at is null)) then return new; end if;
    if new.quiz_attempt_id is not null then
      select a.enrolment_id,t.title into target,message from public.quiz_attempts a join public.assessments t on t.id=a.assessment_id where a.id=new.quiz_attempt_id;
    else
      select a.enrolment_id,t.title into target,message from public.assignment_submissions a join public.assignments t on t.id=a.assignment_id where a.id=new.submission_id;
    end if;
    select student_id into learner from public.enrolments where id=target;
    perform lms_private.queue_communication(learner,case when new.quiz_attempt_id is null then 'instructor_feedback' else 'assessment_result' end,
      'grade:'||new.id||':'||extract(epoch from new.graded_at)||':'||md5(new.feedback||new.score_percent::text),
      message,'/student');
  elsif tg_table_name='certificates' then
    select student_id into learner from public.enrolments where id=new.enrolment_id;
    perform lms_private.queue_communication(learner,'certificate_available','certificate:'||new.id,
      new.course_title,'/student/certificates/'||new.id);
  end if;
  return new;
end;
$$;
revoke all on function lms_private.delivery_events() from public,anon,authenticated;
create trigger checkout_communications after update of checkout_state on public.checkout_orders
  for each row execute function lms_private.delivery_events();
create trigger enrolment_communications after insert or update of status on public.enrolments
  for each row execute function lms_private.delivery_events();
create trigger grade_communications after insert or update on public.grades
  for each row execute function lms_private.delivery_events();
create trigger certificate_communications after insert on public.certificates
  for each row execute function lms_private.delivery_events();

create function lms_private.enrolment_programme(target uuid) returns uuid
language sql stable set search_path='' as $$
  select coalesce(o.programme_id,(select (array_agg(pc.programme_id))[1] from public.programme_courses pc
    where pc.course_id=e.course_id having count(*)=1))
  from public.enrolments e left join public.checkout_orders o on o.order_id=e.order_id where e.id=target
$$;
revoke all on function lms_private.enrolment_programme(uuid) from public,anon,authenticated;

create function lms_private.announcement_visible(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select lms_private.session_allowed() and exists(select 1 from public.announcements a where a.id=target and
    (lms_private.has_permission('communications.manage') or lms_private.teaches_cohort(a.cohort_id) or
    (a.status='published' and a.publishes_at<=now() and (
      (a.cohort_id is null and a.programme_id is null) or lms_private.is_active_cohort(a.cohort_id)
      or exists(select 1 from lms_private.active_enrolments() e where lms_private.enrolment_programme(e.enrolment_id)=a.programme_id)
    ))))
$$;
revoke all on function lms_private.announcement_visible(uuid) from public,anon;
grant execute on function lms_private.announcement_visible(uuid) to authenticated;
alter policy announcements_read on public.announcements using(lms_private.announcement_visible(id));

create function lms_private.publish_programme_announcement(programme uuid,headline text,body text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if not lms_private.session_allowed() or not lms_private.has_permission('communications.manage') then raise insufficient_privilege; end if;
  if length(btrim(headline)) not between 1 and 200 or length(btrim(body)) not between 1 and 10000
    or not exists(select 1 from public.programmes where id=programme and status='published') then raise check_violation; end if;
  insert into public.announcements(programme_id,author_id,title,body,status,publishes_at)
    values(programme,auth.uid(),headline,body,'published',now()) returning id into result;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
    values(auth.uid(),'communication.announcement_published','announcement',result);
  return result;
end;
$$;
create function public.lms_publish_programme_announcement(programme uuid,headline text,body text)
returns uuid language sql set search_path='' as $$ select lms_private.publish_programme_announcement($1,$2,$3) $$;
revoke all on function lms_private.publish_programme_announcement(uuid,text,text),public.lms_publish_programme_announcement(uuid,text,text) from public,anon;
grant execute on function lms_private.publish_programme_announcement(uuid,text,text),public.lms_publish_programme_announcement(uuid,text,text) to authenticated;

create function lms_private.collect_learning_notices() returns void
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
      where c.status='published' and c.kind in ('session','workshop') and c.starts_at between now() and now()+interval '24 hours'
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
      select e.student_id,'recording_available','recording:'||r.id,s.title,'/student/calendar'
      from members e join public.live_classes c on c.cohort_id=e.cohort_id
      join public.cohort_schedule_items s on s.id=c.schedule_item_id and s.status='published'
      join public.zoom_recordings r on r.live_class_id=c.id
      where r.status='ready' and r.released_at between now()-interval '7 days' and now()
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
revoke all on function lms_private.collect_learning_notices() from public,anon,authenticated;

create function lms_private.completion_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare e public.enrolments%rowtype;
begin
  if new.completed_at is null then return new; end if;
  select * into strict e from public.enrolments where id=new.enrolment_id;
  if not exists(select 1 from public.lessons l join public.modules m on m.id=l.module_id
    where l.course_id=e.course_id and l.status='published' and m.status='published'
      and (not lms_private.lesson_work_complete(e.id,l.id) or not exists(select 1 from public.student_progress p
        where p.enrolment_id=e.id and p.lesson_id=l.id and p.completed_at is not null)))
  then
    perform lms_private.queue_communication(e.student_id,'course_complete','course:'||e.id,
      (select title from public.courses where id=e.course_id),'/student');
  end if;
  return new;
end;
$$;
revoke all on function lms_private.completion_notice() from public,anon,authenticated;
create trigger course_completion_communications after insert or update of completed_at on public.student_progress
  for each row execute function lms_private.completion_notice();

create function public.lms_claim_communication_jobs(batch integer default 10)
returns table(id uuid, lease uuid, template text, title text, action_path text, address text, idempotency_key text, attempts integer, sandbox boolean)
language plpgsql security invoker set search_path='' as $$
begin
  update public.email_delivery_logs l set status='failed',last_error_code='retry_window_expired'
    from lms_private.communication_jobs j where l.id=j.id and l.status='queued' and j.first_attempt_at < now()-interval '20 hours'
    and (j.lease_until is null or j.lease_until<=now());
  return query with candidates as (
    select j.id from lms_private.communication_jobs j join public.email_delivery_logs l on l.id=j.id
    where l.status='queued' and j.next_attempt_at<=now() and (j.lease_until is null or j.lease_until<=now())
    order by j.next_attempt_at,j.id for update of j skip locked limit least(greatest(coalesce(batch,1),1),20)
  ), claims as (
    update lms_private.communication_jobs j set lease=gen_random_uuid(),lease_until=now()+interval '2 minutes',
      first_attempt_at=coalesce(j.first_attempt_at,now())
    from candidates c where j.id=c.id returning j.*
  ), logs as (
    update public.email_delivery_logs l set attempt_count=l.attempt_count+1 from claims c where c.id=l.id returning l.*
  )
  select l.id,c.lease,l.template,c.title,c.action_path,
    case when c.order_id is not null then o.registered_email
      when p.suspended_at is null and u.email_confirmed_at is not null and
        (l.template not in ('class_reminder','assignment_reminder','announcement','recording_available','assessment_result',
           'instructor_feedback','course_complete','certificate_available','admin_review') or pref.learning_email is true)
        and not (l.template in ('class_reminder','assignment_reminder') and pref.reminders is false)
        and not (l.template='announcement' and pref.announcements is false) then u.email end,
    l.idempotency_key,l.attempt_count,c.order_id is not null
  from logs l join claims c on c.id=l.id left join public.checkout_orders o on o.order_id=c.order_id
  left join public.profiles p on p.id=l.recipient_id left join auth.users u on u.id=l.recipient_id
  left join public.notification_preferences pref on pref.user_id=l.recipient_id;
end;
$$;
-- Only the job runner can use these functions. The private helper resolves Auth addresses without granting Auth table access.
alter function public.lms_claim_communication_jobs(integer) set search_path='';
alter function public.lms_claim_communication_jobs(integer) set row_security=on;
alter function public.lms_claim_communication_jobs(integer) rename to lms_claim_communication_jobs_worker;
alter function public.lms_claim_communication_jobs_worker(integer) set schema lms_private;
alter function lms_private.lms_claim_communication_jobs_worker(integer) security definer;
revoke all on function lms_private.lms_claim_communication_jobs_worker(integer) from public,anon,authenticated;
grant execute on function lms_private.lms_claim_communication_jobs_worker(integer) to service_role;
create function public.lms_claim_communication_jobs(batch integer default 10)
returns table(id uuid, lease uuid, template text, title text, action_path text, address text, idempotency_key text, attempts integer, sandbox boolean)
language sql set search_path='' as $$ select * from lms_private.lms_claim_communication_jobs_worker($1) $$;

create function lms_private.finish_communication_job(target uuid, ticket uuid, outcome text, receipt text)
returns void language plpgsql security definer set search_path='' as $$
declare attempts integer;
begin
  if outcome not in ('accepted','simulated','retry','failed','suppressed') or
    (outcome='accepted' and coalesce(length(receipt),0) not between 1 and 200)
  then raise invalid_parameter_value; end if;
  perform 1 from lms_private.communication_jobs where id=target and lease=ticket for update;
  if not found then return; end if;
  select attempt_count into strict attempts from public.email_delivery_logs where id=target;
  update public.email_delivery_logs set
    status=case when outcome in ('accepted','simulated') then 'sent'::public.delivery_state
      when outcome='retry' and attempts<5 then 'queued'::public.delivery_state else 'failed'::public.delivery_state end,
    provider_message_id=case when outcome='accepted' then receipt end,
    last_error_code=case when outcome<>'accepted' then outcome end where id=target;
  update lms_private.communication_jobs set lease=null,lease_until=null,
    next_attempt_at=now()+make_interval(mins=>least(360,5*(2^least(attempts,6))::integer)) where id=target;
end;
$$;
create function public.lms_finish_communication_job(target uuid,ticket uuid,outcome text,receipt text default null)
returns void language sql set search_path='' as $$ select lms_private.finish_communication_job($1,$2,$3,$4) $$;
create function public.lms_collect_learning_notices()
returns void language sql set search_path='' as $$ select lms_private.collect_learning_notices() $$;
revoke all on function public.lms_claim_communication_jobs(integer), public.lms_collect_learning_notices(),
  public.lms_finish_communication_job(uuid,uuid,text,text), lms_private.finish_communication_job(uuid,uuid,text,text)
from public,anon,authenticated;
grant execute on function public.lms_claim_communication_jobs(integer), public.lms_collect_learning_notices(),
  public.lms_finish_communication_job(uuid,uuid,text,text), lms_private.finish_communication_job(uuid,uuid,text,text),
  lms_private.collect_learning_notices() to service_role;

create function lms_private.set_communication_setting(setting text, value jsonb, programme uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare key_value text; key_name text; field_value text; image_bytes bytea;
begin
  if not lms_private.session_allowed() then raise insufficient_privilege; end if;
  if setting='certificate' then
    if not lms_private.has_permission('catalogue.manage') then raise insufficient_privilege; end if;
    if programme is not null or jsonb_typeof(value->'enabled') is distinct from 'boolean'
      or coalesce(value->>'minimum_assignment','') !~ '^(100|[0-9]{1,2})$'
      or coalesce(length(btrim(value->>'heading')),0) not between 1 and 80
      or coalesce(length(value->>'signatory'),0)>100 or coalesce(length(value->>'signatory_title'),0)>100
      or value - array['enabled','minimum_assignment','heading','signatory','signatory_title','signature_png','clear_signature']<>'{}' then raise check_violation; end if;
    if value ? 'signature_png' then
      if coalesce(length(value->>'signature_png'),0) not between 44 and 131072 then raise check_violation; end if;
      image_bytes:=decode(value->>'signature_png','base64');
      if octet_length(image_bytes) not between 33 and 98304 or substr(image_bytes,1,16)<>decode('89504e470d0a1a0a0000000d49484452','hex')
        then raise check_violation; end if;
      if substr(image_bytes,17,4) not between decode('00000001','hex') and decode('000003e8','hex')
        or substr(image_bytes,21,4) not between decode('00000001','hex') and decode('00000190','hex')
        then raise check_violation; end if;
    elsif not coalesce((value->>'clear_signature')::boolean,false) then
      value:=value||(select coalesce((select jsonb_strip_nulls(jsonb_build_object('signature_png',p.value->>'signature_png'))
        from public.platform_settings p where p.key='certificates.template'),'{}'::jsonb));
    end if;
    value:=value-'clear_signature';
    key_value:='certificates.template';
  elsif setting='whatsapp' then
    if not lms_private.has_permission('communications.manage') then raise insufficient_privilege; end if;
    if programme is null then
      if coalesce(value->>'number','') !~ '^([+][1-9][0-9]{7,14})?$'
        or value - array['number','enquiry','payment']<>'{}' then raise check_violation; end if;
      key_value:='communications.whatsapp';
    else
      if value - array['enquiry']<>'{}' or not exists(select 1 from public.programmes where id=programme) then raise check_violation; end if;
      key_value:='communications.whatsapp.'||replace(programme::text,'-','');
    end if;
    for key_name,field_value in select * from jsonb_each_text(value) loop
      if length(field_value)>1000 then raise check_violation; end if;
    end loop;
  else raise invalid_parameter_value;
  end if;
  insert into public.platform_settings(key,value) values(key_value,value)
    on conflict(key) do update set value=excluded.value;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
    values(auth.uid(),'settings.'||setting,'platform_settings',programme);
end;
$$;
create function public.lms_set_communication_setting(setting text,value jsonb,programme uuid default null)
returns void language sql set search_path='' as $$ select lms_private.set_communication_setting($1,$2,$3) $$;
revoke all on function lms_private.set_communication_setting(text,jsonb,uuid),public.lms_set_communication_setting(text,jsonb,uuid)
from public,anon;
grant execute on function lms_private.set_communication_setting(text,jsonb,uuid),public.lms_set_communication_setting(text,jsonb,uuid)
to authenticated;

create function public.lms_whatsapp_configuration(programme uuid default null)
returns table(number text,enquiry text,payment text,programme_enquiry text)
language sql stable security definer set search_path='' as $$
  select w.value->>'number',w.value->>'enquiry',w.value->>'payment',p.value->>'enquiry'
  from (select 1) t left join public.platform_settings w on w.key='communications.whatsapp'
    left join public.platform_settings p on p.key='communications.whatsapp.'||replace(programme::text,'-','')
    and exists(select 1 from public.programmes x where x.id=programme and x.status='published')
$$;
revoke all on function public.lms_whatsapp_configuration(uuid) from public;
grant execute on function public.lms_whatsapp_configuration(uuid) to authenticated,anon;

alter table public.certificates add column completed_at timestamptz,
  add column certificate_heading text not null default 'Certificate of completion',
  add column signatory text, add column signatory_title text, add column signature_png text,
  add column programme_id uuid references public.programmes(id),
  add column supersedes uuid references public.certificates(id);
create index certificates_programme on public.certificates(programme_id);

create or replace function lms_private.dashboard_certificate(operation text,target uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  result uuid; current_record public.certificates%rowtype; previous uuid; learner public.enrolments%rowtype;
  programme uuid; awarded_title text; recipient text; finished timestamptz; template jsonb;
  minimum integer; expected integer; covered integer;
begin
  if not (lms_private.session_allowed() and lms_private.has_permission('catalogue.manage')) then raise insufficient_privilege; end if;
  if operation='revoke' then
    update public.certificates set revoked_at=now() where id=target and revoked_at is null returning id into result;
    if not found then raise no_data_found; end if;
  elsif operation in ('issue','reissue') then
    if operation='reissue' then
      select * into strict current_record from public.certificates where id=target;
      previous:=target;
      target:=current_record.enrolment_id;
    end if;
    select * into strict learner from public.enrolments where id=target for update;
    select value into template from public.platform_settings where key='certificates.template';
    if template->>'enabled'='false' then raise check_violation; end if;
    minimum:=coalesce((template->>'minimum_assignment')::integer,0);
    select display_name into recipient from public.profiles where id=learner.student_id and suspended_at is null;
    if coalesce(length(btrim(recipient)),0)=0 or learner.status<>'approved' or not lms_private.course_published(learner.course_id)
      then raise check_violation; end if;
    programme:=lms_private.enrolment_programme(learner.id);
    if programme is null then
      select title into awarded_title from public.courses where id=learner.course_id;
    else
      select title into awarded_title from public.programmes where id=programme and status='published';
    end if;
    if programme is not null and not exists(select 1 from public.programme_courses pc where pc.programme_id=programme and pc.course_id=learner.course_id) then raise check_violation; end if;
    if awarded_title is null then raise check_violation; end if;
    if programme is not null then
      -- A single active certificate per programme and learner, regardless of the selected course.
      perform pg_advisory_xact_lock(hashtextextended(learner.student_id::text||':'||programme::text,0));
    end if;
    select x.* into current_record from public.certificates x join public.enrolments e on e.id=x.enrolment_id
      where x.revoked_at is null and (x.enrolment_id=learner.id or
        (programme is not null and x.programme_id=programme and e.student_id=learner.student_id))
      order by x.issued_at desc limit 1 for update of x;
    if operation='issue' and current_record.id is not null then return current_record.id; end if;
    if operation='reissue' and current_record.id is not null and current_record.id<>previous then
      if current_record.supersedes=previous then return current_record.id; end if;
      raise check_violation;
    end if;

    with courses as (
      select learner.course_id as id where programme is null
      union all select c.id from public.programme_courses pc join public.courses c on c.id=pc.course_id
        where pc.programme_id=programme and c.status='published'
    ), required_lessons as (
      select c.id as course_id,l.id from courses c left join public.modules m on m.course_id=c.id and m.status='published'
        left join public.lessons l on l.module_id=m.id and l.status='published'
      where l.id is not null or not exists(select 1 from public.lessons x join public.modules y on y.id=x.module_id
        where x.course_id=c.id and x.status='published' and y.status='published')
    ), eligible as (
      select e.id,e.course_id
      from courses c join public.enrolments e on e.course_id=c.id join public.access_entitlements x on x.enrolment_id=e.id
      join public.offerings o on o.id=e.offering_id and o.status='published'
      left join public.cohorts h on h.id=e.cohort_id
      where e.student_id=learner.student_id and e.mode=learner.mode and e.status='approved' and e.approved_at<=now()
        and (e.course_id<>learner.course_id or e.id=learner.id)
        and (programme is null or lms_private.enrolment_programme(e.id)=programme)
        and (e.cohort_id is null or h.status='published')
        and x.status='active' and x.starts_at<=now() and (x.expires_at is null or x.expires_at>now())
        and not exists (select 1 from required_lessons r where r.course_id=e.course_id and
          (not lms_private.lesson_work_complete(e.id,r.id)
            or not exists(select 1 from public.student_progress p where p.enrolment_id=e.id and p.lesson_id=r.id and p.completed_at<=now())))
        and not exists (select 1 from public.assignments a join required_lessons r on r.id=a.lesson_id
          where r.course_id=e.course_id and a.status='published' and not exists(
            select 1 from public.assignment_submissions s join public.grades g on g.submission_id=s.id
            where s.assignment_id=a.id and s.enrolment_id=e.id and s.resubmit_until is null
              and s.attempt_number=(select max(s2.attempt_number) from public.assignment_submissions s2
                where s2.assignment_id=a.id and s2.enrolment_id=e.id and s2.status<>'draft')
              and g.score_percent>=minimum and g.published_at<=now()))
    )
    select (select count(*) from required_lessons),count(r.id),max(r.completed_at) into expected,covered,finished
    from (select l.id,min(p.completed_at) as completed_at from required_lessons l join eligible e on e.course_id=l.course_id
      join public.student_progress p on p.enrolment_id=e.id and p.lesson_id=l.id and p.completed_at<=now() group by l.id) r;
    if expected=0 or covered<>expected or finished is null then raise check_violation; end if;
    if current_record.id is not null then update public.certificates set revoked_at=now() where id=current_record.id; end if;
    insert into public.certificates(enrolment_id,recipient_name,course_title,completed_at,certificate_heading,signatory,signatory_title,signature_png,programme_id,supersedes)
      values(learner.id,recipient,awarded_title,finished,coalesce(template->>'heading','Certificate of completion'),
        nullif(template->>'signatory',''),nullif(template->>'signatory_title',''),template->>'signature_png',programme,previous) returning id into result;
  else raise invalid_parameter_value;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),'certificate.'||operation,'certificate',result);
  return result;
end;
$$;

create function public.lms_verify_certificate(reference uuid)
returns table(title text, initials text, completed_on date, state text)
language sql stable security definer set search_path='' as $$
  select case when c.revoked_at is null then c.course_title end,case when c.revoked_at is null then (
    select string_agg(left(word,1),'. ' order by pos) from regexp_split_to_table(btrim(c.recipient_name),'[[:space:]]+')
      with ordinality as parts(word,pos) where pos<=6
  ) end,case when c.revoked_at is null then (coalesce(c.completed_at,c.issued_at) at time zone 'Europe/London')::date end,
  case when c.revoked_at is null then 'valid' else 'revoked' end
  from public.certificates c where c.verification_code=reference
$$;
revoke all on function public.lms_verify_certificate(uuid) from public;
grant execute on function public.lms_verify_certificate(uuid) to anon,authenticated;
create table lms_private.provider_delivery_states (
  message_id uuid primary key,
  status public.delivery_state not null check(status in ('delivered','bounced','failed')),
  recorded_at timestamptz not null default now()
);
create function lms_private.delivery_state_event(message uuid,state public.delivery_state)
returns void language plpgsql security definer set search_path='' as $$
declare current_state public.delivery_state;
begin
  if state not in ('delivered','bounced','failed') then raise check_violation; end if;
  perform pg_advisory_xact_lock(hashtextextended(message::text,11));
  insert into lms_private.provider_delivery_states(message_id,status) values(message,state)
    on conflict(message_id) do update set status=case
      when provider_delivery_states.status='bounced' or excluded.status='bounced' then 'bounced'::public.delivery_state
      when provider_delivery_states.status='delivered' or excluded.status='delivered' then 'delivered'::public.delivery_state
      else 'failed'::public.delivery_state end returning status into current_state;
  update public.email_delivery_logs set status=current_state where provider_message_id=message::text and status<>current_state;
end;
$$;
create function public.lms_record_email_delivery(message uuid,state public.delivery_state)
returns void language sql set search_path='' as $$ select lms_private.delivery_state_event($1,$2) $$;
revoke all on function public.lms_record_email_delivery(uuid,public.delivery_state),lms_private.delivery_state_event(uuid,public.delivery_state)
from public,anon,authenticated;
grant execute on function public.lms_record_email_delivery(uuid,public.delivery_state),lms_private.delivery_state_event(uuid,public.delivery_state)
to service_role;

create function lms_private.reconcile_delivery_on_accept() returns trigger
language plpgsql security definer set search_path='' as $$
declare provider_state public.delivery_state;
begin
  if new.provider_message_id ~ '^[0-9a-f-]{36}$' then
    perform pg_advisory_xact_lock(hashtextextended(new.provider_message_id,11));
    select status into provider_state from lms_private.provider_delivery_states where message_id=new.provider_message_id::uuid;
    if found then new.status:=provider_state; end if;
  end if;
  return new;
end;
$$;
revoke all on function lms_private.reconcile_delivery_on_accept() from public,anon,authenticated;
create trigger email_delivery_reconcile before insert or update of provider_message_id on public.email_delivery_logs
  for each row execute function lms_private.reconcile_delivery_on_accept();

create function public.lms_certificate_template() returns jsonb
language sql stable security definer set search_path='' as $$
  select (value-'signature_png')||jsonb_build_object('has_signature',value ? 'signature_png') from public.platform_settings where key='certificates.template'
    and lms_private.session_allowed() and lms_private.has_permission('catalogue.manage')
$$;
revoke all on function public.lms_certificate_template() from public,anon;
grant execute on function public.lms_certificate_template() to authenticated;
create function lms_private.queue_approved_notice(target uuid)
returns void language plpgsql security definer set search_path='' as $$
declare e public.enrolments%rowtype; checkout uuid;
begin
  if not lms_private.session_allowed() or not lms_private.has_permission('enrolment.manage') then raise insufficient_privilege; end if;
  select * into strict e from public.enrolments where id=target and status='approved';
  if not exists(select 1 from public.access_entitlements x join public.profiles p on p.id=e.student_id
    where x.enrolment_id=e.id and x.status='active' and x.starts_at<=now() and (x.expires_at is null or x.expires_at>now())
      and p.suspended_at is null) then raise check_violation; end if;
  select order_id into checkout from public.checkout_orders where order_id=e.order_id and checkout_state='paid';
  if checkout is null and exists(select 1 from public.checkout_orders where order_id=e.order_id) then raise check_violation; end if;
  perform lms_private.queue_communication(e.student_id,'enrolment_approved','approved-email:'||e.id,
    'Your enrolment has been approved','/student',checkout,true,false,true);
  insert into public.audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),'communication.approval_requested','enrolment',e.id);
end;
$$;
create function public.lms_queue_approved_notice(target uuid) returns void
language sql set search_path='' as $$ select lms_private.queue_approved_notice($1) $$;
revoke all on function lms_private.queue_approved_notice(uuid),public.lms_queue_approved_notice(uuid) from public,anon;
grant execute on function lms_private.queue_approved_notice(uuid),public.lms_queue_approved_notice(uuid) to authenticated;
commit;
