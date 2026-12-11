begin;

alter table public.assessments add column due_at timestamptz,
  add column time_limit_minutes integer check (time_limit_minutes between 1 and 480);
alter table public.quiz_questions add column kind text not null default 'single'
  check (kind in ('single','multiple','boolean','short','written','case_study'));
alter table public.quiz_attempts add column written_answers jsonb not null default '{}',
  add column objective_points bigint not null default 0,
  add column expires_at timestamptz;
alter table public.assignments add column due_at timestamptz, add column rubric text not null default '',
  add column allow_zip boolean not null default false;
alter table public.assignment_submissions add column resubmit_until timestamptz, add column resubmit_feedback text;
alter table public.learning_resources add column category text not null default 'Other',
  add column description text not null default '', add column scope text not null default 'lesson',
  add column assignment_id uuid references public.assignments(id),
  add column programme_id uuid references public.programmes(id), add column cohort_id uuid references public.cohorts(id),
  add constraint library_scope check (
    (scope in ('lesson','global') and programme_id is null and cohort_id is null)
    or (scope='programme' and programme_id is not null and cohort_id is null)
    or (scope='cohort' and cohort_id is not null and programme_id is null)
  );
create index library_category_title on public.learning_resources(category,title);
create index library_programme on public.learning_resources(programme_id);
create index library_cohort on public.learning_resources(cohort_id);
create index quiz_review_queue on public.quiz_attempts(status,submitted_at);

create function lms_private.library_visible(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select lms_private.session_allowed() and exists (
    select 1 from public.learning_resources r where r.id=target and (
      r.assignment_id is null or exists(select 1 from public.assignments a where a.id=r.assignment_id
        and (a.status='published' or lms_private.can_edit_course(a.course_id)))
    ) and (
      lms_private.has_permission('catalogue.manage')
      or (r.scope='lesson' and lms_private.can_read_learning_item(r.lesson_id,r.status))
      or (r.scope='cohort' and lms_private.teaches_cohort(r.cohort_id))
      or (r.status='published' and r.scope<>'lesson' and exists(
        select 1 from lms_private.active_enrolments() e where
          r.scope='global' or (r.scope='cohort' and r.cohort_id=e.cohort_id)
          or (r.scope='programme' and exists (
            select 1 from public.enrolments n left join public.checkout_orders o on o.order_id=n.order_id
            where n.id=e.enrolment_id and (o.programme_id=r.programme_id or
              (o.programme_id is null and exists (select 1 from public.programme_courses pc where pc.course_id=n.course_id
                and pc.programme_id=r.programme_id)
              and 1=(select count(*) from public.programme_courses pc where pc.course_id=n.course_id)))
          ))
      ))
    )
  )
$$;
revoke all on function lms_private.library_visible(uuid) from public,anon;
grant execute on function lms_private.library_visible(uuid) to authenticated;
alter policy resources_read on public.learning_resources using (lms_private.library_visible(id));
create or replace function lms_private.can_download_object(bucket text, object_key text) returns boolean
language sql stable security definer set search_path='' as $$
  select case bucket
    when 'lms-learning-resources' then exists (
      select 1 from public.learning_resources r where r.object_key=can_download_object.object_key
        and lms_private.library_visible(r.id)
    )
    when 'lms-assignment-submissions' then lms_private.session_allowed() and exists (
      select 1 from public.submission_files f join public.assignment_submissions s on s.id=f.submission_id
      where f.object_key=can_download_object.object_key and f.cleared_for_download
        and lms_private.can_read_work(s.enrolment_id)
    )
    else false end
$$;
update storage.buckets set allowed_mime_types=allowed_mime_types || array[
 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-excel','text/csv',
 'text/plain','application/sql','application/zip','application/octet-stream','image/png','image/jpeg','image/webp'
] where id in ('lms-learning-resources','lms-assignment-submissions');
alter function lms_private.curriculum_write(text,jsonb) rename to curriculum_write_legacy;
revoke all on function lms_private.curriculum_write_legacy(text,jsonb) from public,anon,authenticated;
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
  position_no integer;
  state public.publication_state := coalesce(nullif(fields->>'status','')::public.publication_state,'draft');
  key_value text := fields->>'object_key';
  option_id uuid;
  choices text[];
  correct_options integer[];
  question_kind text;
  resource_scope text;
  label_value text := btrim(coalesce(fields->>'title',''));
begin
  if not lms_private.session_allowed() or not(manager or lms_private.has_permission('cohort.teach')) then raise insufficient_privilege; end if;
  if jsonb_typeof(fields) is distinct from 'object' or octet_length(fields::text)>150000 then raise invalid_parameter_value; end if;

  if operation not in ('assessment','question','assignment','resource') then
    return lms_private.curriculum_write_legacy(operation,fields);
  end if;
  case operation
    when 'assessment' then
      if target is not null then select lesson_id into strict parent_id from public.assessments where id=target; end if;
      select course_id into strict course from public.lessons where id=parent_id;
      if not lms_private.can_edit_course(course) then raise insufficient_privilege; end if;
      if target is null then
        insert into public.assessments(course_id,lesson_id,title,instructions,status,pass_percent,max_attempts,due_at,time_limit_minutes)
          values(course,parent_id,label_value,coalesce(fields->>'body',''),state,coalesce(nullif(fields->>'pass_percent','')::smallint,70),
            nullif(fields->>'max_attempts','')::smallint,nullif(fields->>'due_at','')::timestamptz,
            nullif(fields->>'time_limit_minutes','')::integer) returning id into result;
      else
        update public.assessments set title=label_value,instructions=coalesce(fields->>'body',''),status=state,
          pass_percent=coalesce(nullif(fields->>'pass_percent','')::smallint,70),max_attempts=nullif(fields->>'max_attempts','')::smallint,
          due_at=nullif(fields->>'due_at','')::timestamptz,time_limit_minutes=nullif(fields->>'time_limit_minutes','')::integer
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
        question_kind:=coalesce(nullif(fields->>'question_kind',''),'single');
        choices:=array(select btrim(value) from jsonb_array_elements_text(fields->'choices') where btrim(value)<>'');
        correct_options:=string_to_array(regexp_replace(coalesce(fields->>'answer',''),'[[:space:]]','','g'),',')::integer[];
        if question_kind='boolean' then choices:=array['True','False']; end if;
        if question_kind in ('short','written','case_study') then
          choices:=array[]::text[];
          correct_options:=array[]::integer[];
        elsif question_kind not in ('single','multiple','boolean')
          or cardinality(choices) not between 2 and 6 or cardinality(correct_options)<1
          or (question_kind<>'multiple' and cardinality(correct_options)<>1)
          or exists(select 1 from unnest(correct_options) n where n not between 1 and cardinality(choices))
          or cardinality(correct_options)<>(select count(distinct n) from unnest(correct_options) n)
        then raise check_violation; end if;
        if target is null then
          insert into public.quiz_questions(assessment_id,position,prompt,points,kind)
            select parent_id,coalesce(max(position),0)+1,label_value,coalesce(nullif(fields->>'points','')::integer,1),question_kind
            from public.quiz_questions where assessment_id=parent_id returning id into result;
        else
          update public.quiz_questions set prompt=label_value,kind=question_kind,points=coalesce(nullif(fields->>'points','')::integer,1)
            where id=target returning id into result;
          delete from public.quiz_options where question_id=target;
        end if;
        for position_no in 1..cardinality(choices) loop
          insert into public.quiz_options(question_id,position,label) values(result,position_no,choices[position_no]) returning id into option_id;
          if position_no=any(correct_options) then insert into public.quiz_answer_keys(question_id,option_id) values(result,option_id); end if;
        end loop;
      end if;
    when 'assignment' then
      if target is not null then select lesson_id into strict parent_id from public.assignments where id=target; end if;
      select course_id into strict course from public.lessons where id=parent_id;
      if not lms_private.can_edit_course(course) then raise insufficient_privilege; end if;
      if target is null then
        insert into public.assignments(course_id,lesson_id,title,instructions,status,due_at,rubric,allow_zip)
          values(course,parent_id,label_value,coalesce(fields->>'body',''),state,nullif(fields->>'due_at','')::timestamptz,
            coalesce(fields->>'rubric',''),coalesce((fields->>'allow_zip')::boolean,false)) returning id into result;
      else
        update public.assignments set title=label_value,instructions=coalesce(fields->>'body',''),status=state,
          due_at=nullif(fields->>'due_at','')::timestamptz,rubric=coalesce(fields->>'rubric',''),
          allow_zip=coalesce((fields->>'allow_zip')::boolean,false) where id=target returning id into result;
      end if;
    when 'resource' then
      if not lms_private.curriculum_scope('lesson',parent_id) then raise insufficient_privilege; end if;
      resource_scope:=coalesce(nullif(fields->>'resource_scope',''),'lesson');
      if resource_scope<>'lesson' and not manager then raise insufficient_privilege; end if;
      if resource_scope='programme' and not exists(select 1 from public.programme_courses pc join public.lessons l on l.course_id=pc.course_id
        where l.id=parent_id and pc.programme_id=related) then raise check_violation; end if;
      if resource_scope='cohort' and not exists(select 1 from public.cohorts c join public.lessons l on l.course_id=c.course_id
        where l.id=parent_id and c.id=related) then raise check_violation; end if;
      if fields->>'assignment_id' is not null and not exists(select 1 from public.assignments
        where id=nullif(fields->>'assignment_id','')::uuid and lesson_id=parent_id)
        and fields->>'assignment_id'<>'' then raise check_violation; end if;
      if target is not null then
        update public.learning_resources set title=label_value,status=state,category=coalesce(nullif(fields->>'category',''),'Other'),
          description=coalesce(fields->>'summary',''),scope=resource_scope,
          programme_id=case when resource_scope='programme' then related end,
          cohort_id=case when resource_scope='cohort' then related end,
          assignment_id=nullif(fields->>'assignment_id','')::uuid
          where id=target and lesson_id=parent_id and (manager or scope='lesson') returning id into result;
      else
        if key_value is null or split_part(key_value,'/',1)<>parent_id::text
          or key_value !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.](png|jpg|jpeg|webp|pdf|doc|docx|xlsx|xls|csv|sql|pbix|zip)$'
          or not exists(select 1 from storage.objects o where o.bucket_id='lms-learning-resources' and o.name=key_value)
          then raise check_violation; end if;
        insert into public.learning_resources(lesson_id,title,object_key,status,category,description,scope,programme_id,cohort_id,assignment_id)
          values(parent_id,label_value,key_value,state,coalesce(nullif(fields->>'category',''),'Other'),coalesce(fields->>'summary',''),resource_scope,
            case when resource_scope='programme' then related end,case when resource_scope='cohort' then related end,
            nullif(fields->>'assignment_id','')::uuid) returning id into result;
      end if;
  end case;
  if result is null then raise no_data_found; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
    values(actor,'curriculum.'||operation,'curriculum',result);
  return result;
end;
$$;


revoke all on function lms_private.curriculum_write(text,jsonb) from public,anon,authenticated;
grant execute on function lms_private.curriculum_write(text,jsonb) to authenticated;
create or replace function public.lms_curriculum_write(operation text,fields jsonb)
returns uuid language sql set search_path='' as $$ select lms_private.curriculum_write($1,$2) $$;

create function lms_private.start_assessment(current_enrolment uuid,target uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.assessments%rowtype; previous public.quiz_attempts%rowtype; result uuid;
begin
  if not lms_private.session_allowed() or not exists(select 1 from public.enrolments
    where id=current_enrolment and student_id=auth.uid() for update) then raise insufficient_privilege; end if;
  select * into a from public.assessments where id=target and status='published' for share;
  if not found or not lms_private.can_read_lesson(a.lesson_id,current_enrolment) then raise insufficient_privilege; end if;
  if a.due_at<=clock_timestamp() or not exists(select 1 from public.quiz_questions where assessment_id=target)
    then raise check_violation; end if;
  select * into previous from public.quiz_attempts where assessment_id=target and enrolment_id=current_enrolment
    order by attempt_number desc limit 1;
  if previous.status='draft' and (previous.expires_at is null or previous.expires_at>clock_timestamp())
    then return previous.id; end if;
  if coalesce(previous.attempt_number,0)>=a.max_attempts then raise check_violation; end if;
  insert into public.quiz_attempts(assessment_id,enrolment_id,course_id,attempt_number,expires_at)
    values(target,current_enrolment,a.course_id,coalesce(previous.attempt_number,0)+1,
      least(a.due_at,now()+make_interval(mins=>a.time_limit_minutes))) returning id into result;
  return result;
end;
$$;
create function public.lms_start_assessment(current_enrolment uuid,target uuid)
returns uuid language sql set search_path='' as $$ select lms_private.start_assessment($1,$2) $$;

create or replace function lms_private.submit_learning_work(work_kind text,current_enrolment uuid,target uuid,response jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  a public.assessments%rowtype; task public.assignments%rowtype; e public.enrolments%rowtype;
  previous public.assignment_submissions%rowtype; attempt public.quiz_attempts%rowtype;
  q public.quiz_questions%rowtype; answer jsonb; written jsonb:='{}'; selected uuid[];
  objective bigint:=0; possible bigint:=0; subjective boolean:=false; score numeric;
  deadline timestamptz; notes_value text; file_key text; file_name text; result uuid;
begin
  if not lms_private.session_allowed() then raise insufficient_privilege; end if;
  select * into e from public.enrolments where id=current_enrolment and student_id=auth.uid() for update;
  if not found then raise insufficient_privilege; end if;
  if work_kind='quiz' then
    select * into a from public.assessments where id=target and status='published' for share;
    if not found or not lms_private.can_read_lesson(a.lesson_id,e.id) then raise insufficient_privilege; end if;
    if jsonb_typeof(response) is distinct from 'object' or octet_length(response::text)>200000
      or a.due_at<=clock_timestamp() then raise check_violation; end if;
    select * into attempt from public.quiz_attempts where assessment_id=target and enrolment_id=e.id
      order by attempt_number desc limit 1 for update;
    if response ? '_attempt' then
      if attempt.id::text is distinct from response->>'_attempt' then raise check_violation; end if;
      if attempt.status<>'draft' then return attempt.id; end if;
    end if;
    if attempt.status='draft' then
      if attempt.expires_at<=clock_timestamp() then raise check_violation; end if;
      result:=attempt.id;
    elsif a.time_limit_minutes is null then
      result:=lms_private.start_assessment(e.id,target);
    else raise check_violation;
    end if;
    for q in select * from public.quiz_questions where assessment_id=target loop
      possible:=possible+q.points;
      answer:=response->q.id::text;
      if q.kind in ('short','written','case_study') then
        if jsonb_typeof(answer) is distinct from 'string' or length(btrim(answer #>> '{}')) not between 1 and (case when q.kind='short' then 1000 else 10000 end)
          then raise check_violation; end if;
        written:=written||jsonb_build_object(q.id,answer);
        subjective:=true;
      else
        if jsonb_typeof(answer)='string' then answer:=jsonb_build_array(answer); end if;
        if jsonb_typeof(answer) is distinct from 'array' then raise check_violation; end if;
        if jsonb_array_length(answer) not between 1 and (case when q.kind='multiple' then 6 else 1 end)
          then raise check_violation; end if;
        select array_agg(distinct o.id order by o.id) into selected
          from jsonb_array_elements_text(answer) s(value) join public.quiz_options o on o.id::text=s.value and o.question_id=q.id;
        if coalesce(cardinality(selected),0)<>jsonb_array_length(answer) then raise check_violation; end if;
        insert into public.quiz_responses(attempt_id,assessment_id,question_id,option_id)
          select result,target,q.id,x from unnest(selected) x;
        if selected=(select array_agg(k.option_id order by k.option_id) from public.quiz_answer_keys k where k.question_id=q.id)
          then objective:=objective+q.points; end if;
      end if;
    end loop;
    if possible=0 then raise check_violation; end if;
    update public.quiz_attempts set status=case when subjective then 'submitted'::public.work_state else 'graded'::public.work_state end,
      submitted_at=now(),written_answers=written,objective_points=objective where id=result;
    if not subjective then
      score:=round(100::numeric*objective/possible,2);
      insert into public.grades(quiz_attempt_id,score_percent,feedback,published_at)
        values(result,score,case when score>=a.pass_percent then 'Passed' else 'Below the pass mark' end,now());
    end if;
  elsif work_kind='assignment' then
    select * into task from public.assignments where id=target and status='published' for share;
    if not found or not lms_private.can_read_lesson(task.lesson_id,e.id) then raise insufficient_privilege; end if;
    select * into previous from public.assignment_submissions where assignment_id=target and enrolment_id=e.id
      order by attempt_number desc limit 1 for update;
    if found and previous.status<>'draft' and (previous.resubmit_until is null or previous.resubmit_until<=clock_timestamp()) then raise check_violation; end if;
    select due_at into deadline from public.cohort_assignment_deadlines where cohort_id=e.cohort_id and assignment_id=target;
    if coalesce(previous.resubmit_until,deadline,task.due_at)<=clock_timestamp() then
      raise exception 'Assignment deadline has passed' using errcode='23514';
    end if;
    notes_value:=case when jsonb_typeof(response)='string' then response #>> '{}' else coalesce(response->>'notes','') end;
    file_key:=response->>'file_key';
    file_name:=response->>'file_name';
    if notes_value is null or length(notes_value)>20000 or (btrim(notes_value)='' and file_key is null) then raise check_violation; end if;
    if file_key is not null and (
      split_part(file_key,'/',1)<>e.student_id::text or
      file_key !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.](pdf|docx|xlsx|csv|sql|pbix|png|jpg|webp|zip)$'
      or (file_key like '%.zip' and not task.allow_zip) or coalesce(length(file_name),0) not between 1 and 200
      or not exists(select 1 from storage.objects where bucket_id='lms-assignment-submissions' and name=file_key)
    ) then raise check_violation; end if;
    if previous.status='draft' then
      update public.assignment_submissions set status='submitted',notes=notes_value,submitted_at=now()
        where id=previous.id returning id into result;
    else
      insert into public.assignment_submissions(assignment_id,enrolment_id,course_id,attempt_number,status,notes,submitted_at)
        values(target,e.id,task.course_id,coalesce(previous.attempt_number,0)+1,'submitted',notes_value,now()) returning id into result;
    end if;
    if file_key is not null then
      insert into public.submission_files(submission_id,object_key,original_name) values(result,file_key,file_name);
    end if;
  else raise invalid_parameter_value;
  end if;
  return result;
end;
$$;

create function lms_private.review_phase_eight(operation text,target uuid,payload jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare a public.quiz_attempts%rowtype; s public.assignment_submissions%rowtype;
  q public.quiz_questions%rowtype; target_enrolment uuid; feedback text:=coalesce(payload->>'feedback','');
  sum_points bigint; total bigint; points integer; score numeric; deadline timestamptz;
begin
  if not lms_private.session_allowed() or length(feedback)>6000 then raise insufficient_privilege; end if;
  if operation='grade_quiz' then
    select * into strict a from public.quiz_attempts where id=target for update;
    target_enrolment:=a.enrolment_id;
  elsif operation='resubmit' then
    select * into strict s from public.assignment_submissions where id=target for update;
    target_enrolment:=s.enrolment_id;
  else raise invalid_parameter_value;
  end if;
  if not lms_private.can_review_work(target_enrolment) or exists(select 1 from public.enrolments
      where id=target_enrolment and student_id=auth.uid()) then raise insufficient_privilege; end if;
  if operation='grade_quiz' then
    if a.status not in ('submitted','graded') or a.written_answers='{}' then raise check_violation; end if;
    sum_points:=a.objective_points;
    for q in select * from public.quiz_questions where assessment_id=a.assessment_id and kind in ('short','written','case_study') loop
      points:=(payload->'points'->>q.id::text)::integer;
      if points is null or points not between 0 and q.points then raise check_violation; end if;
      sum_points:=sum_points+points;
    end loop;
    select sum(x.points) into total from public.quiz_questions x where x.assessment_id=a.assessment_id;
    score:=round(100::numeric*sum_points/total,2);
    insert into public.grades(quiz_attempt_id,graded_by,score_percent,feedback,published_at)
      values(target,auth.uid(),score,feedback,now())
      on conflict(quiz_attempt_id) do update set graded_by=excluded.graded_by,score_percent=excluded.score_percent,
        feedback=excluded.feedback,graded_at=now(),published_at=now();
    update public.quiz_attempts set status='graded' where id=target;
  else
    deadline:=(payload->>'deadline')::timestamptz;
    if s.status='draft' or deadline is null or deadline<=clock_timestamp() or btrim(feedback)='' or exists(
      select 1 from public.assignment_submissions where assignment_id=s.assignment_id and enrolment_id=s.enrolment_id
        and attempt_number>s.attempt_number
    ) then raise check_violation; end if;
    update public.assignment_submissions set resubmit_until=deadline,resubmit_feedback=feedback where id=target;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
    values(auth.uid(),'learning.'||operation,case when operation='grade_quiz' then 'quiz_attempt' else 'assignment_submission' end,target);
end;
$$;
create function public.lms_review_phase_eight(operation text,target uuid,payload jsonb)
returns void language sql set search_path='' as $$ select lms_private.review_phase_eight($1,$2,$3) $$;
revoke all on function lms_private.start_assessment(uuid,uuid), public.lms_start_assessment(uuid,uuid),
  lms_private.review_phase_eight(text,uuid,jsonb), public.lms_review_phase_eight(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function lms_private.start_assessment(uuid,uuid), public.lms_start_assessment(uuid,uuid),
  lms_private.review_phase_eight(text,uuid,jsonb), public.lms_review_phase_eight(text,uuid,jsonb) to authenticated;

create function lms_private.lesson_work_complete(learner uuid,lesson uuid) returns boolean
language sql stable set search_path='' as $$
  select not exists (
    select 1 from public.assessments a where a.lesson_id=lesson and a.status='published' and not exists (
      select 1 from public.quiz_attempts q join public.grades g on g.quiz_attempt_id=q.id
      where q.enrolment_id=learner and q.assessment_id=a.id and q.status='graded'
        and g.published_at<=now() and g.score_percent>=a.pass_percent
    )
  ) and not exists (
    select 1 from public.assignments a where a.lesson_id=lesson and a.status='published' and not exists (
      select 1 from public.assignment_submissions s join public.grades g on g.submission_id=s.id
      where s.enrolment_id=learner and s.assignment_id=a.id and s.status='graded' and g.published_at<=now()
        and s.resubmit_until is null and not exists (
          select 1 from public.assignment_submissions newer where newer.enrolment_id=learner
            and newer.assignment_id=a.id and newer.attempt_number>s.attempt_number and newer.status<>'draft'
        )
    )
  )
$$;
revoke all on function lms_private.lesson_work_complete(uuid,uuid) from public,anon,authenticated;
create function lms_private.check_learning_completion() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='student_progress' then
    if new.completed_at is not null and not lms_private.lesson_work_complete(new.enrolment_id,new.lesson_id)
      then raise check_violation; end if;
  elsif not exists (select 1 from public.access_entitlements ent where ent.enrolment_id=new.enrolment_id
      and ent.status='active' and ent.starts_at<=now() and (ent.expires_at is null or ent.expires_at>now()))
    or exists (
    select 1 from public.enrolments e join public.lessons l on l.course_id=e.course_id
      join public.modules m on m.id=l.module_id where e.id=new.enrolment_id
      and l.status='published' and m.status='published' and not lms_private.lesson_work_complete(e.id,l.id)
  ) then raise check_violation;
  end if;
  return new;
end;
$$;
revoke all on function lms_private.check_learning_completion() from public,anon,authenticated;
create trigger phase_eight_progress before insert or update of completed_at on public.student_progress
  for each row execute function lms_private.check_learning_completion();
create trigger phase_eight_certificate before insert on public.certificates
  for each row execute function lms_private.check_learning_completion();
create function lms_private.programme_completion(current_enrolment uuid)
returns table (programme_title text, completed integer, total integer)
language sql stable security definer set search_path='' as $$
  with selected as (
    select e.*,p.id as programme,p.title
    from lms_private.active_enrolments() a join public.enrolments e on e.id=a.enrolment_id
    left join public.checkout_orders o on o.order_id=e.order_id
    join public.programmes p on p.id=coalesce(o.programme_id, (
      select (array_agg(pc.programme_id))[1] from public.programme_courses pc where pc.course_id=e.course_id having count(*)=1
    )) and p.status='published'
    where e.id=current_enrolment and lms_private.session_allowed()
  )
  select s.title,count(*) filter (where exists (
    select 1 from lms_private.active_enrolments() a
    join public.enrolments e on e.id=a.enrolment_id
    left join public.checkout_orders o on o.order_id=e.order_id
    join public.student_progress x on x.enrolment_id=e.id and x.lesson_id=l.id and x.completed_at is not null
    where e.course_id=l.course_id and e.mode=s.mode
      and (l.course_id<>s.course_id or e.id=s.id)
      and (o.programme_id=s.programme or (o.programme_id is null and
        1=(select count(*) from public.programme_courses pc where pc.course_id=e.course_id)))
      and lms_private.lesson_work_complete(e.id,l.id)
  ))::integer,count(*)::integer
  from selected s
  join public.programme_courses pc on pc.programme_id=s.programme
  join public.courses c on c.id=pc.course_id and c.status='published'
  join public.modules m on m.course_id=c.id and m.status='published'
  join public.lessons l on l.module_id=m.id and l.status='published'
  group by s.title
$$;
create function public.lms_programme_completion(current_enrolment uuid)
returns table(programme_title text,completed integer,total integer)
language sql stable set search_path='' as $$ select * from lms_private.programme_completion($1) $$;
revoke all on function lms_private.programme_completion(uuid), public.lms_programme_completion(uuid) from public,anon,authenticated;
grant execute on function lms_private.programme_completion(uuid), public.lms_programme_completion(uuid) to authenticated;

-- The aggregate evaluates academic completion even if a saved completion predates a new requirement.
create or replace function lms_private.learning_path(current_enrolment uuid)
returns table (lesson_id uuid,module_title text,lesson_title text,duration_minutes integer,kind public.lesson_kind,
  available boolean,completed boolean,position_seconds integer,last_opened timestamptz)
language sql stable security definer set search_path='' as $$
  select l.id,m.title,l.title,l.duration_minutes,l.kind,lms_private.can_read_lesson(l.id,e.enrolment_id),
    p.completed_at is not null and lms_private.lesson_work_complete(e.enrolment_id,l.id),
    coalesce(p.position_seconds,0),p.updated_at
  from lms_private.active_enrolments() e
  join public.modules m on m.course_id=e.course_id and m.status='published'
  join public.lessons l on l.module_id=m.id and l.status='published'
  left join public.student_progress p on p.enrolment_id=e.enrolment_id and p.lesson_id=l.id
  where e.enrolment_id=current_enrolment and lms_private.course_published(e.course_id) and lms_private.session_allowed()
  order by m.position,l.position
$$;

create function lms_private.quarantined_attachment(target uuid) returns text
language sql stable security definer set search_path='' as $$
  select f.object_key from public.submission_files f join public.assignment_submissions s on s.id=f.submission_id
    join public.enrolments e on e.id=s.enrolment_id
  where f.id=target and not f.cleared_for_download and s.status<>'draft' and e.student_id<>auth.uid()
    and lms_private.session_allowed() and lms_private.can_review_work(e.id)
$$;
create function public.lms_quarantined_attachment(target uuid) returns text
language sql stable set search_path='' as $$ select lms_private.quarantined_attachment($1) $$;
revoke all on function lms_private.quarantined_attachment(uuid),public.lms_quarantined_attachment(uuid) from public,anon,authenticated;
grant execute on function lms_private.quarantined_attachment(uuid),public.lms_quarantined_attachment(uuid) to authenticated;

commit;
