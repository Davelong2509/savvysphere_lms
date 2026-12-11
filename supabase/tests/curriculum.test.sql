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

update public.assessments set status='draft' where id=pg_temp.fixture(81);
update public.assignments set status='draft' where id=pg_temp.fixture(87);
select '1..8';
set local role authenticated;
do $$
declare programme uuid; first_course uuid; second_course uuid; item uuid; offering uuid; price uuid;
begin
  perform pg_temp.actor(4);
  perform pg_temp.denied($q$select public.lms_curriculum_write('programme','{"title":"Forbidden"}')$q$,'42501');
  perform pg_temp.actor(3);
  perform pg_temp.assert(public.lms_curriculum_scope('course',pg_temp.fixture(11)), 'assigned instructor can use course editor');
  perform pg_temp.assert(not public.lms_curriculum_scope('course',pg_temp.fixture(12)), 'instructor cannot edit unassigned course');
  perform pg_temp.denied(format('select public.lms_curriculum_write(%L,%L)', 'release',
      jsonb_build_object('parent',pg_temp.fixture(52),'related',pg_temp.fixture(42),'rule','immediate')), '42501');
  perform pg_temp.actor(2);
  programme:=public.lms_curriculum_write('programme','{"title":"Test catalogue","slug":"test-catalogue","status":"published"}');
  first_course:=public.lms_curriculum_write('course',jsonb_build_object('parent',programme,'title','Course Alpha','slug','course-alpha','status','published'));
  second_course:=public.lms_curriculum_write('course',jsonb_build_object('parent',programme,'title','Course Beta','slug','course-beta','status','published'));
  perform pg_temp.assert((select count(*)=2 from public.programme_courses where programme_id=programme),'new courses attached to programme');
  perform public.lms_curriculum_write('reorder',jsonb_build_object('area','programme_courses','parent',programme,'order',jsonb_build_array(second_course,first_course)));
  perform pg_temp.assert((select position=1 from public.programme_courses where programme_id=programme and course_id=second_course),'saved course order');
  perform pg_temp.denied(format('select public.lms_curriculum_write(%L,%L)','reorder',jsonb_build_object('area','programme_courses','parent',programme,'order',jsonb_build_array(first_course,pg_temp.fixture(11)))),'23514');
  item:=public.lms_curriculum_write('module',jsonb_build_object('parent',first_course,'title','Test module','status','published'));
  perform pg_temp.assert((select course_id=first_course from public.modules where id=item),'module attached to course');
  item:=public.lms_curriculum_write('lesson',jsonb_build_object('parent',item,'title','Test lesson','kind','text','duration_minutes',15,'status','published'));
  perform pg_temp.assert((select duration_minutes=15 from public.lessons where id=item),'duration persisted');
  offering:=public.lms_curriculum_write('offering',jsonb_build_object('parent',first_course,'mode','self_paced','manual',false,'access_days',10,'status','published'));
  price:=public.lms_curriculum_write('price',jsonb_build_object('parent',offering,'currency','GBP','amount_minor',2500));
  perform public.lms_curriculum_write('price',jsonb_build_object('parent',offering,'currency','GBP','amount_minor',5000));
  perform pg_temp.assert((select not active from public.course_prices where id=price),'price history retained');
  perform pg_temp.assert((select count(id)=1 from public.course_prices where offering_id=offering and active),'one active currency price');
  perform public.lms_curriculum_write('prerequisite',jsonb_build_object('area','course','parent',first_course,'related',second_course));
  perform pg_temp.denied(format('select public.lms_curriculum_write(%L,%L)','prerequisite',jsonb_build_object('area','course','parent',second_course,'related',first_course)),'23514');
  perform public.lms_curriculum_write('programme_instructor',jsonb_build_object('parent',programme,'related',pg_temp.fixture(3)));
  perform public.lms_curriculum_write('course_instructor',jsonb_build_object('parent',first_course,'related',pg_temp.fixture(3)));
  perform pg_temp.actor(3);
  perform pg_temp.assert(public.lms_curriculum_scope('course',first_course),'explicit course assignment enables instructor editing');
end;
$$;
select 'ok 1 - scoped authoring, ordering, prices, cycle and instructor assignment';

do $$
begin
  perform pg_temp.actor(3);
  perform public.lms_curriculum_write('release',jsonb_build_object('parent',pg_temp.fixture(51),'related',pg_temp.fixture(41),'rule','immediate'));
  perform public.lms_curriculum_write('release',jsonb_build_object('parent',pg_temp.fixture(51),'related',pg_temp.fixture(42),'rule','manual'));
  perform public.lms_curriculum_write('prerequisite',jsonb_build_object('area','lesson','parent',pg_temp.fixture(42),'related',pg_temp.fixture(41)));
  perform pg_temp.denied(format('select public.lms_curriculum_write(%L,%L)','prerequisite',jsonb_build_object('area','lesson','parent',pg_temp.fixture(41),'related',pg_temp.fixture(42))),'23514');
  perform pg_temp.actor(4);
  perform pg_temp.assert((select available from public.lms_learning_path(pg_temp.fixture(71)) where lesson_id=pg_temp.fixture(41)), 'immediate lesson in active cohort');
  perform pg_temp.assert((select not available from public.lms_learning_path(pg_temp.fixture(71)) where lesson_id=pg_temp.fixture(42)), 'manual lesson listed as locked');
  perform pg_temp.assert((select count(*)=0 from public.lessons where id=pg_temp.fixture(42)), 'lock hides lesson body');
  perform pg_temp.denied($q$select public.lms_save_lesson_progress(pg_temp.fixture(72),pg_temp.fixture(42),0,true)$q$,'42501');
  perform pg_temp.actor(3);
  perform public.lms_curriculum_write('unlock',jsonb_build_object('parent',pg_temp.fixture(51),'related',pg_temp.fixture(42)));
  perform pg_temp.actor(4);
  perform pg_temp.assert((select not available from public.lms_learning_path(pg_temp.fixture(71)) where lesson_id=pg_temp.fixture(42)), 'manual unlock cannot bypass prerequisite');
  perform public.lms_save_lesson_progress(pg_temp.fixture(71),pg_temp.fixture(41),23,true);
  perform pg_temp.assert((select position_seconds=23 and completed from public.lms_learning_path(pg_temp.fixture(71)) where lesson_id=pg_temp.fixture(41)), 'resume and completion persisted per enrolment');
  perform pg_temp.assert((select count(*)=1 from public.lessons where id=pg_temp.fixture(42)), 'completed prerequisite permits manually unlocked lesson');
  perform pg_temp.actor(7);
  perform pg_temp.assert((select not available from public.lms_learning_path(pg_temp.fixture(74)) where lesson_id=pg_temp.fixture(42)), 'self-paced learner cannot use another learner completion');
end;
$$;
select 'ok 2 - immediate and manual release with prerequisite-scoped completion';

do $$
begin
  perform pg_temp.actor(3);
  perform public.lms_curriculum_write('release',jsonb_build_object('parent',pg_temp.fixture(51),'related',pg_temp.fixture(42),
    'rule','date','starts_at',now()+interval '1 day'));
  perform pg_temp.actor(4);
  perform pg_temp.assert((select not available from public.lms_learning_path(pg_temp.fixture(71)) where lesson_id=pg_temp.fixture(42)), 'future date remains locked');
  perform pg_temp.actor(3);
  perform public.lms_curriculum_write('release',jsonb_build_object('parent',pg_temp.fixture(51),'related',pg_temp.fixture(42),
    'rule','offset','offset_days',-1));
  perform pg_temp.actor(4);
  perform pg_temp.assert((select available from public.lms_learning_path(pg_temp.fixture(71)) where lesson_id=pg_temp.fixture(42)), 'relative date passes');
  perform pg_temp.actor(3);
  perform public.lms_curriculum_write('release',jsonb_build_object('parent',pg_temp.fixture(51),'related',pg_temp.fixture(42),'rule','prerequisites'));
  perform pg_temp.actor(4);
  perform pg_temp.assert((select available from public.lms_learning_path(pg_temp.fixture(71)) where lesson_id=pg_temp.fixture(42)), 'prerequisites-only rule passes');
  perform pg_temp.actor(2);
  perform public.lms_curriculum_write('programme',jsonb_build_object('id',pg_temp.fixture(10),'title','Development Data Programme','slug','local-data-programme','status','archived'));
  perform pg_temp.actor(4);
  perform pg_temp.assert((select count(*)=0 from public.lms_learning_path(pg_temp.fixture(71))), 'archived programme closes learning path');
  perform pg_temp.actor(2);
  perform public.lms_curriculum_write('programme',jsonb_build_object('id',pg_temp.fixture(10),'title','Development Data Programme','slug','local-data-programme','status','published'));
end;
$$;
select 'ok 3 - date, cohort-relative and prerequisite-only release and programme publication';

reset role;
insert into storage.objects(bucket_id,name)
values('lms-lesson-media',pg_temp.fixture(41)::text||'/'||pg_temp.fixture(850)::text||'.mp4'),
      ('lms-programme-covers',pg_temp.fixture(10)::text||'/'||pg_temp.fixture(851)::text||'.png');
set local role authenticated;
do $$
begin
  perform pg_temp.actor(3);
  perform public.lms_curriculum_write('media',jsonb_build_object('parent',pg_temp.fixture(41),'object_key',pg_temp.fixture(41)::text||'/'||pg_temp.fixture(850)::text||'.mp4'));
  perform pg_temp.denied(format('select public.lms_curriculum_write(%L,%L)','media',jsonb_build_object('parent',pg_temp.fixture(42),'object_key',pg_temp.fixture(41)::text||'/'||pg_temp.fixture(850)::text||'.mp4')),'23514');
  perform pg_temp.actor(2);
  perform public.lms_curriculum_write('cover',jsonb_build_object('parent',pg_temp.fixture(10),'object_key',pg_temp.fixture(10)::text||'/'||pg_temp.fixture(851)::text||'.png'));
  perform pg_temp.actor(4);
  perform pg_temp.assert((select count(*)=1 from storage.objects where bucket_id='lms-lesson-media'),'entitled learner can read private media');
  perform pg_temp.assert((select count(*)=1 from storage.objects where bucket_id='lms-programme-covers'),'published programme cover available to member');
  perform pg_temp.actor(5);
  perform pg_temp.assert((select count(*)=0 from storage.objects where bucket_id='lms-lesson-media'),'cross-cohort media denied');
end;
$$;
select 'ok 4 - uploads bind to the authorized entity and media reads follow release';

do $$
declare work uuid; question uuid; answer uuid; instruction uuid; result uuid;
begin
  perform pg_temp.actor(3);
  work:=public.lms_curriculum_write('assessment',jsonb_build_object('parent',pg_temp.fixture(41),'title','Release quiz','status','published','max_attempts',1));
  question:=public.lms_curriculum_write('question',jsonb_build_object('parent',work,'title','Question?','choices',jsonb_build_array('Yes','No'),'answer',1,'points',2));
  select option_id into answer from public.lms_editor_answer_keys(work) where question_id=question;
  perform pg_temp.assert(answer is not null,'staff see correct options');
  perform pg_temp.actor(4);
  perform pg_temp.assert((select count(*)=0 from public.lms_editor_answer_keys(work)),'learner cannot see correct options');
  result:=public.lms_submit_learning_work('quiz',pg_temp.fixture(71),work,jsonb_build_object(question::text,answer::text));
  perform pg_temp.assert((select score_percent=100 from public.grades where quiz_attempt_id=result),'quiz score calculated and published');
  perform pg_temp.denied(format('select public.lms_submit_learning_work(%L,%L,%L,%L)','quiz',pg_temp.fixture(71),work,jsonb_build_object(question::text,answer::text)),'23514');
  perform pg_temp.actor(3);
  instruction:=public.lms_curriculum_write('assignment',jsonb_build_object('parent',pg_temp.fixture(41),'title','Written assignment','body','Submit a short note.','status','published'));
  perform public.lms_curriculum_write('deadline',jsonb_build_object('parent',pg_temp.fixture(51),'related',instruction,'starts_at',now()-interval '1 hour'));
  perform pg_temp.actor(4);
  perform pg_temp.denied(format('select public.lms_submit_learning_work(%L,%L,%L,%L)','assignment',pg_temp.fixture(71),instruction,'"Late answer"'),'23514');
  perform pg_temp.actor(3);
  perform public.lms_curriculum_write('deadline',jsonb_build_object('parent',pg_temp.fixture(51),'related',instruction,'starts_at',now()+interval '1 hour'));
  perform pg_temp.actor(4);
  result:=public.lms_submit_learning_work('assignment',pg_temp.fixture(71),instruction,'"Student response"');
  perform pg_temp.assert((select notes='Student response' from public.assignment_submissions where id=result),'assignment response stored');
end;
$$;
select 'ok 5 - assessment answers, attempts, grades and assignment deadlines';

do $$
declare session uuid; announcement uuid;
begin
  perform pg_temp.actor(3);
  session:=public.lms_curriculum_write('schedule',jsonb_build_object('parent',pg_temp.fixture(51),'title','Academy class',
    'starts_at',now()+interval '1 day','join_url','https://zoom.us/j/123456','status','published'));
  announcement:=public.lms_curriculum_write('announcement',jsonb_build_object('parent',pg_temp.fixture(51),'title','Academy notice',
    'body','A cohort announcement.','status','published'));
  perform pg_temp.actor(4);
  perform pg_temp.assert((select join_url='https://zoom.us/j/123456' from public.cohort_schedule_items where id=session),'assigned learner sees session');
  perform pg_temp.assert((select count(*)=1 from public.announcements where id=announcement),'assigned learner sees announcement');
  perform pg_temp.actor(5);
  perform pg_temp.assert((select count(*)=0 from public.cohort_schedule_items where id=session),'different cohort cannot see class link');
  perform pg_temp.assert((select count(*)=0 from public.announcements where id=announcement),'different cohort cannot see announcement');
end;
$$;
select 'ok 6 - scheduled class and announcement scope';

reset role;
insert into public.courses(id,title,slug,status) values(pg_temp.fixture(901),'Auto course','auto-course','published');
insert into public.offerings(id,course_id,mode,status,manual_approval_required,access_days)
values(pg_temp.fixture(902),pg_temp.fixture(901),'self_paced','published',false,10);
insert into public.course_prices(id,offering_id,currency,amount_minor)
values(pg_temp.fixture(903),pg_temp.fixture(902),'GBP',2500);
insert into public.orders(id,student_id,offering_id,price_id,currency,total_minor,status)
values(pg_temp.fixture(904),pg_temp.fixture(5),pg_temp.fixture(902),pg_temp.fixture(903),'GBP',2500,'confirmed');
insert into public.enrolments(id,student_id,offering_id,course_id,mode,order_id)
values(pg_temp.fixture(905),pg_temp.fixture(5),pg_temp.fixture(902),pg_temp.fixture(901),'self_paced',pg_temp.fixture(904));
insert into public.payments(order_id,provider,provider_payment_id,currency,amount_minor,status,settled_at)
values(pg_temp.fixture(904),'stripe','fixture-incomplete','GBP',500,'succeeded',now());
do $$
begin
  perform pg_temp.assert((select status='pending' from public.enrolments where id=pg_temp.fixture(905)),'insufficient payment cannot activate');
end;
$$;
insert into public.payments(order_id,provider,provider_payment_id,currency,amount_minor,status,settled_at)
values(pg_temp.fixture(904),'stripe','fixture-complete','GBP',2500,'succeeded',now());
do $$
begin
  perform pg_temp.assert((select status='approved' from public.enrolments where id=pg_temp.fixture(905)),'verified payment approves automatic offering');
  perform pg_temp.assert((select expires_at=starts_at+interval '240 hours' from public.access_entitlements where enrolment_id=pg_temp.fixture(905)),
    'duration applied to entitlement');
  perform pg_temp.assert((select status='pending' from public.enrolments where id=pg_temp.fixture(73)),'manual payment remains pending');
end;
$$;
select 'ok 7 - verified automatic approval and access expiry with manual approval preserved';
insert into public.courses(id,title,slug,status) values(pg_temp.fixture(910),'Required course','required-course','published');
insert into public.modules(id,course_id,title,position,status) values(pg_temp.fixture(911),pg_temp.fixture(910),'Foundation',1,'published');
insert into public.lessons(id,module_id,course_id,title,position,status)
values(pg_temp.fixture(912),pg_temp.fixture(911),pg_temp.fixture(910),'Foundation lesson',1,'published');
insert into public.offerings(id,course_id,mode,status,manual_approval_required)
values(pg_temp.fixture(913),pg_temp.fixture(910),'self_paced','published',false);
insert into public.enrolments(id,student_id,offering_id,course_id,mode,status,approved_at)
values(pg_temp.fixture(914),pg_temp.fixture(7),pg_temp.fixture(913),pg_temp.fixture(910),'self_paced','approved',now());
insert into public.access_entitlements(enrolment_id,status) values(pg_temp.fixture(914),'active');
set local role authenticated;
do $$
begin
  perform pg_temp.actor(2);
  perform public.lms_curriculum_write('prerequisite',jsonb_build_object('area','course','parent',pg_temp.fixture(11),'related',pg_temp.fixture(910)));
  perform pg_temp.actor(7);
  perform pg_temp.assert((select count(*)=0 from public.lms_learning_path(pg_temp.fixture(74))),'required course blocks target curriculum');
  perform public.lms_save_lesson_progress(pg_temp.fixture(914),pg_temp.fixture(912),0,true);
  perform pg_temp.assert((select count(*)>0 from public.lms_learning_path(pg_temp.fixture(74))),'completion of required course opens target curriculum');
end;
$$;
select 'ok 8 - required course completion controls dependent access';
rollback;
