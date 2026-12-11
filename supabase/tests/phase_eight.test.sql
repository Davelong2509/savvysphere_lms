begin;

create function pg_temp.fixture(n integer) returns uuid language sql immutable
as $$ select ('00000000-0000-4600-8000-' || lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.actor(n integer) returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture(n),'role','authenticated',
    'session_id',pg_temp.fixture(100+n),'aal',case when n in (1,2) then 'aal2' else 'aal1' end)::text,true)
$$;
create function pg_temp.assert(condition boolean,label text) returns void language plpgsql as $$
begin
  if condition is distinct from true then raise exception 'Failed assertion: %',label; end if;
end;
$$;
create function pg_temp.denied(statement text, expected text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlstate=expected then return; end if;
    raise exception 'Expected %, got %: %',expected,sqlstate,sqlerrm;
  end;
  raise exception 'Statement unexpectedly succeeded';
end;
$$;
insert into auth.sessions(id,user_id) select pg_temp.fixture(100+n),pg_temp.fixture(n) from generate_series(1,7) n;

select '1..3';
-- Leave the legacy quiz and assignment fixtures in the other regression suites.
update public.assessments set status='draft' where id=pg_temp.fixture(81);
update public.assignments set status='draft' where id=pg_temp.fixture(87);

set local role authenticated;
do $$
declare assessment uuid; question uuid; written uuid; result uuid; options jsonb; answers jsonb;
begin
  perform pg_temp.actor(3);
  assessment:=public.lms_curriculum_write('assessment',jsonb_build_object('parent',pg_temp.fixture(41),
    'title','Mixed timed quiz','status','published','max_attempts',1,'time_limit_minutes',15));
  question:=public.lms_curriculum_write('question',jsonb_build_object('parent',assessment,'title','Select two',
    'question_kind','multiple','choices',jsonb_build_array('One','Two','Three'),'answer','1,3','points',3));
  written:=public.lms_curriculum_write('question',jsonb_build_object('parent',assessment,'title','Explain a case',
    'question_kind','case_study','choices','[]'::jsonb,'points',2));
  select jsonb_agg(option_id) into options from public.lms_editor_answer_keys(assessment);
  answers:=jsonb_build_object(question,options,written,'Review the data ownership matrix.');
  perform pg_temp.actor(4);
  perform pg_temp.assert((select count(*)=0 from public.lms_editor_answer_keys(assessment)), 'answer key stays private');
  perform pg_temp.denied(format('select public.lms_submit_learning_work(%L,%L,%L,%L)',
    'quiz',pg_temp.fixture(71),assessment,answers),'23514');
  result:=public.lms_start_assessment(pg_temp.fixture(71),assessment);
  perform pg_temp.assert(public.lms_start_assessment(pg_temp.fixture(71),assessment)=result, 'start is idempotent');
  perform pg_temp.assert(public.lms_submit_learning_work('quiz',pg_temp.fixture(71),assessment,answers)=result, 'submit updates open attempt');
  perform pg_temp.assert((select status='submitted' and objective_points=3 from public.quiz_attempts where id=result),
    'objective points counted and case study held for marking');
  perform pg_temp.denied($q$select public.lms_save_lesson_progress(pg_temp.fixture(71),pg_temp.fixture(41),0,true)$q$,'23514');
  perform pg_temp.actor(5);
  perform pg_temp.assert((select count(*)=0 from public.quiz_attempts where id=result),'another learner cannot read the attempt');
  perform pg_temp.denied(format('select public.lms_review_phase_eight(%L,%L,%L)','grade_quiz',result,'{}'),'42501');
  perform pg_temp.actor(3);
  perform public.lms_review_phase_eight('grade_quiz',result,jsonb_build_object('points',jsonb_build_object(written,1),'feedback','Good analysis.'));
  perform pg_temp.actor(4);
  perform pg_temp.assert((select score_percent=80 from public.grades where quiz_attempt_id=result),'combined mark published');
  perform public.lms_save_lesson_progress(pg_temp.fixture(71),pg_temp.fixture(41),0,true);
  perform pg_temp.assert((select completed>0 from public.lms_programme_completion(pg_temp.fixture(71))), 'verified work contributes to programme completion');
  perform pg_temp.denied(format('select public.lms_start_assessment(%L,%L)',pg_temp.fixture(71),assessment),'23514');
end;
$$;
select 'ok 1 - mixed marking, attempt limits, privacy and earned completion';

reset role;
insert into public.assessments(id,course_id,lesson_id,title,status,time_limit_minutes)
  values(pg_temp.fixture(920),pg_temp.fixture(11),pg_temp.fixture(41),'Expired assessment','published',10);
insert into public.quiz_questions(id,assessment_id,position,prompt,kind) values
  (pg_temp.fixture(921),pg_temp.fixture(920),1,'Explain governance.','short');
insert into public.quiz_attempts(assessment_id,enrolment_id,course_id,attempt_number,started_at,expires_at) values
  (pg_temp.fixture(920),pg_temp.fixture(71),pg_temp.fixture(11),1,now()-interval '11 minutes',now()-interval '1 minute');
set local role authenticated;
do $$
begin
  perform pg_temp.actor(4);
  perform pg_temp.denied(format('select public.lms_submit_learning_work(%L,%L,%L,%L)',
    'quiz',pg_temp.fixture(71),pg_temp.fixture(920),jsonb_build_object(pg_temp.fixture(921),'Late answer')),'23514');
end;
$$;
select 'ok 2 - expired attempt rejects a late answer';

reset role;
insert into storage.objects(bucket_id,name) values
  ('lms-learning-resources','fixtures/eight.pdf'),
  ('lms-assignment-submissions',pg_temp.fixture(4)::text||'/'||pg_temp.fixture(925)::text||'.pdf');
insert into public.learning_resources(id,lesson_id,title,object_key,status,scope,cohort_id)
  values(pg_temp.fixture(926),pg_temp.fixture(41),'Private cohort worksheet','fixtures/eight.pdf',
    'published','cohort',pg_temp.fixture(51));
set local role authenticated;
do $$
declare task uuid; result uuid;
begin
  perform pg_temp.actor(3);
  task:=public.lms_curriculum_write('assignment',jsonb_build_object('parent',pg_temp.fixture(41),
    'title','Glossary assignment','body','Submit definitions.','status','published','rubric','Accuracy and completeness'));
  perform pg_temp.actor(4);
  perform pg_temp.assert((select count(*)=1 from storage.objects where name='fixtures/eight.pdf'),'eligible cohort can read resource');
  result:=public.lms_submit_learning_work('assignment',pg_temp.fixture(71),task,jsonb_build_object(
    'file_key',pg_temp.fixture(4)::text||'/'||pg_temp.fixture(925)::text||'.pdf','file_name','glossary.pdf'));
  perform pg_temp.assert((select not cleared_for_download from public.submission_files where submission_id=result),'file begins quarantined');
  perform pg_temp.assert((select count(*)=0 from storage.objects where name like '%'||pg_temp.fixture(925)::text||'.pdf'),'quarantined file cannot be read');
  perform pg_temp.actor(5);
  perform pg_temp.assert((select count(*)=0 from public.learning_resources where id=pg_temp.fixture(926)),'other cohort lacks resource metadata');
  perform pg_temp.assert((select count(*)=0 from storage.objects where name='fixtures/eight.pdf'),'other cohort lacks resource file');
  perform pg_temp.actor(3);
  perform public.lms_review_phase_eight('resubmit',result,jsonb_build_object('deadline',now()+interval '1 day','feedback','Add owners.'));
  perform pg_temp.actor(4);
  perform public.lms_submit_learning_work('assignment',pg_temp.fixture(71),task,'"Revised glossary"');
  perform pg_temp.assert((select count(*)=2 from public.assignment_submissions where assignment_id=task),'resubmission preserves the original');
end;
$$;
select 'ok 3 - cohort resource scope, quarantined upload and resubmission';
rollback;
