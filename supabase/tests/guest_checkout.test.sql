begin;

create function pg_temp.assert(condition boolean, label text) returns void language plpgsql as $$
begin
  if condition is distinct from true then raise exception 'Failed assertion: %',label; end if;
end;
$$;

select '1..3';
select pg_temp.assert(not has_function_privilege('anon','public.lms_guest_status(uuid,text)','execute')
  and not has_function_privilege('authenticated','public.lms_guest_bind(uuid,uuid)','execute'),
  'guest operations require the server role');
select 'ok 1 - guest operations are server only';

insert into public.course_prices(id,offering_id,currency,amount_minor)
values ('00000000-0000-4600-8000-000000000229','00000000-0000-4600-8000-000000000021','GBP',100);
insert into public.cohorts(id,offering_id,course_id,name,status,starts_at)
values ('00000000-0000-4600-8000-000000000259','00000000-0000-4600-8000-000000000020',
  '00000000-0000-4600-8000-000000000011','Guest test cohort','published',now()+interval '1 day');

do $$
declare item record; target uuid; reference uuid; learner uuid; invite uuid; session_id text; email text;
begin
  for item in select * from public.lms_guest_catalogue() where price_id in
    ('00000000-0000-4600-8000-000000000229','00000000-0000-4600-8000-000000000022')
  loop
    email := item.delivery::text || '@example.invalid';
    target := public.lms_guest_prepare(item.programme_id,item.price_id,'','Guest learner',
      email,repeat('a',64),item.amount_minor,true,item.cohort_id);
    select o.reference into reference from public.orders o where o.id=target;
    perform pg_temp.assert(public.lms_guest_prepare(item.programme_id,item.price_id,'','Guest learner',
      email,repeat('a',64),item.amount_minor,true,item.cohort_id)=target,'same browser retries reuse the order');
    begin
      perform public.lms_guest_prepare(item.programme_id,item.price_id,'','Guest learner',
        email,repeat('b',64),item.amount_minor,true,item.cohort_id);
      raise exception 'Another browser obtained the order';
    exception when unique_violation then null;
    end;
    perform pg_temp.assert(not exists(select 1 from public.lms_guest_status(reference,repeat('b',64))),
      'reference without the browser secret cannot disclose order');
    perform pg_temp.assert(exists(select 1 from public.lms_guest_status(reference,repeat('a',64))),
      'purchasing browser can read order');
    perform pg_temp.assert(not exists(select 1 from public.lms_guest_paid_account(target)), 'no account provisioning before payment');
    session_id := 'cs_test_'||replace(target::text,'-','');
    perform public.lms_checkout_attach(target,session_id);
    perform public.lms_checkout_apply(target,session_id,'guest-paid-'||target,'fixture',now(),
      public.lms_checkout_observation(),jsonb_build_object('state','paid','currency','GBP','total',item.amount_minor,
        'intent','pi_'||replace(target::text,'-','')));
    perform pg_temp.assert(exists(select 1 from public.lms_guest_paid_account(target) a where a.learner is null),
      'verified payment permits account provisioning');
    learner := gen_random_uuid();
    insert into auth.users(id,aud,role,email) values(learner,'authenticated','authenticated',email);
    perform public.lms_guest_bind(target,learner);
    perform public.lms_guest_bind(target,learner);
    perform pg_temp.assert((select count(*)=1 and bool_and(e.offering_id=item.offering_id and e.cohort_id is not distinct from item.cohort_id)
      from public.enrolments e where e.order_id=target),'bind is idempotent and scoped to the selected path');
    if item.manual_approval then
      perform pg_temp.assert(not exists(select 1 from public.lms_checkout_email_claim(target)), 'manual approval gates email');
      perform pg_temp.assert(public.lms_guest_invitation(target,repeat('e',64)) is null,'manual approval gates invitation');
    else
      perform pg_temp.assert(exists(select 1 from public.lms_checkout_email_claim(target)), 'new learner is eligible for email');
      invite := public.lms_guest_invitation(target,repeat('f',64));
      perform pg_temp.assert(invite is not null and public.lms_guest_invitation(target,repeat('f',64))=invite,
        'invitation retries reuse the same link');
      perform pg_temp.assert(public.lms_invitation_state(repeat('f',64))='set_password', 'new learner sets a password');
    end if;
  end loop;
end;
$$;
select 'ok 2 - guest pricing, order privacy, verified payment and path scope';
select 'ok 3 - automatic invitation and manual approval boundary';
rollback;
