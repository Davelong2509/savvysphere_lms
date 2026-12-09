begin;

create function pg_temp.fixture(n integer) returns uuid language sql immutable
as $$ select ('00000000-0000-4600-8000-' || lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.actor(n integer, assurance text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture(n),'role','authenticated',
    'session_id',pg_temp.fixture(100+n),'aal',assurance)::text,true)
$$;
create function pg_temp.assert(condition boolean,label text) returns void language plpgsql as $$
begin
  if condition is distinct from true then raise exception 'Failed assertion: %',label; end if;
end;
$$;
create function pg_temp.denied(statement text, expected text) returns void language plpgsql as $$
begin
  begin execute statement; exception when others then
    if sqlstate=expected then return; end if;
    raise exception 'Expected %, got %: %',expected,sqlstate,sqlerrm;
  end;
  raise exception 'Statement unexpectedly succeeded';
end;
$$;
create function pg_temp.order_id(kind text) returns uuid language sql as $$
  select current_setting('lms_checkout_tests.'||kind)::uuid
$$;
create function pg_temp.apply_state(kind text, event_key text, state text, total bigint, refunded bigint default 0,
  dispute text default null, explicit_version bigint default null)
returns void language sql as $$
  select public.lms_checkout_apply(pg_temp.order_id(kind),'cs_test_'||kind,event_key,'checkout.fixture',now(),
    coalesce(explicit_version,public.lms_checkout_observation()),
    jsonb_build_object('state',state,'currency','GBP','total',total,'intent','pi_'||kind,'refunded',refunded,'dispute',dispute,
      'receipt','https://pay.stripe.com/receipts/fixture','settled',now(),
      'session_status',case when state='failed' then 'open' when state='expired' then 'expired' else 'complete' end))
$$;

insert into auth.sessions(id,user_id) select pg_temp.fixture(100+n),pg_temp.fixture(n) from generate_series(1,7) n;
insert into public.course_prices(id,offering_id,currency,amount_minor)
values (pg_temp.fixture(220),pg_temp.fixture(21),'GBP',15000),(pg_temp.fixture(221),pg_temp.fixture(21),'EUR',18500);
update public.offerings set access_days=30 where id=pg_temp.fixture(21);
insert into public.cohorts(id,offering_id,course_id,name,status,starts_at) values
  (pg_temp.fixture(250),pg_temp.fixture(20),pg_temp.fixture(11),'Upcoming cohort','published',now()+interval '5 days'),
  (pg_temp.fixture(251),pg_temp.fixture(20),pg_temp.fixture(11),'Alternate cohort','published',now()+interval '15 days');

select '1..10';
set local role anon;
select pg_temp.denied('select public.lms_checkout_catalogue()','42501');
select pg_temp.denied('select public.lms_checkout_observation()','42501');
select 'ok 1 - anonymous checkout and processing privileges';

set local role authenticated;
do $$
begin
  perform pg_temp.actor(3);
  perform pg_temp.denied($q$select public.lms_checkout_admin('discount',pg_temp.fixture(21),'{"code":"SAVE20","percent":20,"active":true}')$q$,'42501');
  perform pg_temp.actor(2);
  perform pg_temp.denied('select public.lms_checkout_totals()','42501');
  perform pg_temp.actor(2,'aal2');
  perform public.lms_checkout_admin('discount',pg_temp.fixture(21),'{"code":"SAVE20","percent":20,"active":true}');
  perform pg_temp.denied($q$select public.lms_checkout_admin('access_policy',pg_temp.fixture(21),'{"policy":"revoke"}')$q$,'42501');
  perform pg_temp.actor(4);
  perform pg_temp.assert((select count(*)=4 from public.lms_checkout_catalogue()),'published offerings and future cohorts only');
  perform pg_temp.assert((select total_minor=12000 and subtotal_minor=15000 from public.lms_checkout_quote(pg_temp.fixture(10),pg_temp.fixture(220),'SAVE20')), 'server-owned percentage price');
  perform pg_temp.denied($q$select public.lms_checkout_quote(pg_temp.fixture(10),pg_temp.fixture(22),'SAVE20',pg_temp.fixture(250))$q$,'22023');
  perform pg_temp.denied($q$select public.lms_checkout_prepare(pg_temp.fixture(10),pg_temp.fixture(220),'SAVE20','Learner',1,true)$q$,'23514');
  perform pg_temp.denied($q$select public.lms_checkout_prepare(pg_temp.fixture(10),pg_temp.fixture(220),'SAVE20','Learner',12000,false)$q$,'22023');
  perform pg_temp.denied($q$select * from public.checkout_orders$q$,'42501');
  perform pg_temp.denied($q$select public.lms_checkout_attach(gen_random_uuid(),'cs_test_forged')$q$,'42501');
  perform pg_temp.denied('select public.lms_checkout_observation()','42501');
  perform pg_temp.actor(7);
  perform pg_temp.denied($q$select public.lms_checkout_prepare(pg_temp.fixture(10),pg_temp.fixture(220),'','Learner',15000,true)$q$,'23505');
end;
$$;
select 'ok 2 - database pricing, verified session, discounts and enrolment duplication';

do $$
declare automatic uuid; transfer uuid;
begin
  perform pg_temp.actor(4);
  automatic:=public.lms_checkout_prepare(pg_temp.fixture(10),pg_temp.fixture(220),'SAVE20','Learner One',12000,true,null,'+447700900000');
  perform set_config('lms_checkout_tests.automatic',automatic::text,true);
  perform pg_temp.assert(public.lms_checkout_prepare(pg_temp.fixture(10),pg_temp.fixture(220),'SAVE20','Learner One',12000,true)=automatic,
    'retry maps to existing order');
  perform pg_temp.assert((select count(*)=0 from public.enrolments where order_id=automatic),'checkout creates no access');
  transfer:=public.lms_checkout_prepare(pg_temp.fixture(10),pg_temp.fixture(22),'','Learner One',25000,true,pg_temp.fixture(250));
  perform set_config('lms_checkout_tests.manual',transfer::text,true);
  perform set_config('lms_checkout_tests.ref',(select reference from public.orders where id=automatic)::text,true);
  perform pg_temp.assert((select checkout_state='creating' and enrolment_status is null
    from public.lms_checkout_status(current_setting('lms_checkout_tests.ref')::uuid)),'status reads never fulfil');
  perform pg_temp.actor(5);
  perform pg_temp.assert((select count(*)=0 from public.lms_checkout_status(current_setting('lms_checkout_tests.ref')::uuid)), 'reference cannot expose another learner');
  perform pg_temp.assert((select count(*)=0 from public.lms_checkout_order_links(array[current_setting('lms_checkout_tests.ref')::uuid])),
    'checkout history is owner filtered');
  perform set_config('lms_checkout_tests.cancelling',public.lms_checkout_prepare(pg_temp.fixture(10),pg_temp.fixture(220),'','Learner Two',15000,true)::text,true);
end;
$$;
select 'ok 3 - duplicate preparation, reference privacy and non-fulfilling reads';

set local role service_role;
select pg_temp.denied($q$select public.lms_checkout_apply(pg_temp.order_id('automatic'),'cs_live_fixture','bad','fixture',now(),1,'{}')$q$,'23514');
select pg_temp.assert(public.lms_checkout_attach(pg_temp.order_id('automatic'),'cs_test_automatic'),'link test session');
select pg_temp.assert(not public.lms_checkout_attach(pg_temp.order_id('automatic'),'cs_test_second'),'reject replacement session');
select pg_temp.denied($q$select pg_temp.apply_state('automatic','evt_wrong_amount','paid',1)$q$,'23514');
select pg_temp.assert(public.lms_checkout_attach(pg_temp.order_id('manual'),'cs_test_manual'),'link manual checkout');
select pg_temp.assert(public.lms_checkout_attach(pg_temp.order_id('cancelling'),'cs_test_cancelling'),'link cancellable checkout');
select set_config('lms_checkout_tests.stale',public.lms_checkout_observation()::text,true);
select pg_temp.apply_state('cancelling','evt_fail','failed',15000);
select pg_temp.apply_state('cancelling','evt_expire','expired',15000);
select pg_temp.apply_state('manual','evt_delay','processing',25000);
select pg_temp.apply_state('automatic','evt_initial','processing',12000);
reset role;
select pg_temp.assert((select status='cancelled' from public.orders where id=pg_temp.order_id('cancelling')),'explicitly expired checkout cancelled');
select pg_temp.assert((select status='failed' from public.payments where order_id=pg_temp.order_id('cancelling')),'failed attempt recorded');
select pg_temp.assert((select count(*)=0 from public.enrolments where order_id in (pg_temp.order_id('manual'),pg_temp.order_id('cancelling'))),
  'delayed and failed payments never create enrolments');
select 'ok 4 - sandbox session binding, currency checks, failed, cancelled and pending states';

set local role service_role;
select public.lms_checkout_event_failed('evt_auto_paid','checkout.session.completed',now());
select pg_temp.apply_state('automatic','evt_auto_paid','paid',12000);
select pg_temp.apply_state('automatic','evt_auto_paid','refunded',12000,12000);
select pg_temp.apply_state('automatic','evt_stale','processing',12000,0,null,current_setting('lms_checkout_tests.stale')::bigint);
select pg_temp.apply_state('manual','evt_manual_paid','paid',25000);
reset role;
select pg_temp.assert((select count(*)=1 from public.payments where order_id=pg_temp.order_id('automatic') and status='succeeded'),
  'duplicate and out-of-order events preserve verified payment');
select pg_temp.assert((select status='approved' from public.enrolments where order_id=pg_temp.order_id('automatic')),
  'automatic purchase associated with the current existing Academy account');
select pg_temp.assert((select count(*)=1 from public.payment_events where provider_event_id='evt_auto_paid'
  and processed_at is not null and processing_error_code is null),'durable idempotency after failed delivery');
select pg_temp.assert((select a.expires_at-a.starts_at=interval '30 days' from public.access_entitlements a
  join public.enrolments e on e.id=a.enrolment_id where e.order_id=pg_temp.order_id('automatic')),'snapshotted access duration');
select pg_temp.assert((select e.status='pending' and a.enrolment_id is null from public.enrolments e
  left join public.access_entitlements a on a.enrolment_id=e.id where e.order_id=pg_temp.order_id('manual')),
  'successful delayed payment still awaits manual approval');
select pg_temp.assert((select count(*)=2 from public.notifications where kind='payment_review'),'admin and super admin notified');
select 'ok 5 - verified asynchronous fulfilment, duplicate delivery and automatic versus manual approval';

set local role service_role;
select pg_temp.assert((select count(*)=1 from public.lms_checkout_email_claim(pg_temp.order_id('automatic'))),'eligible automatic email claimed');
select pg_temp.assert((select count(*)=0 from public.lms_checkout_email_claim(pg_temp.order_id('automatic'))),'lease prevents duplicate send');
select pg_temp.assert((select count(*)=0 from public.lms_checkout_email_claim(pg_temp.order_id('manual'))),'manual enrolment waits for approval');
select public.lms_checkout_email_sent(pg_temp.order_id('automatic'));
reset role;
select pg_temp.assert((select sent_at is not null from public.checkout_email_queue where order_id=pg_temp.order_id('automatic')),'email acceptance recorded');
select 'ok 6 - automatic email queue, lease and durable completion';

set local role authenticated;
do $$
begin
  perform pg_temp.actor(2,'aal2');
  perform pg_temp.assert((select count(reference)=1 from public.lms_checkout_admin_list(current_setting('lms_checkout_tests.ref'),'paid',1,false)),
    'exact reference and status filtering');
  perform pg_temp.assert((select gross_minor='37000' and net_minor='37000' from public.lms_checkout_totals()),
    'test totals exclude legacy payments and cancelled orders');
  perform public.lms_checkout_admin('cohort',pg_temp.order_id('manual'),jsonb_build_object('cohort',pg_temp.fixture(251)));
  perform pg_temp.assert((select cohort_id=pg_temp.fixture(251) from public.enrolments where order_id=pg_temp.order_id('manual')),
    'eligible reassignment preserves offering');
end;
$$;
reset role;
select lms_private.approve_enrolment(pg_temp.fixture(2),pg_temp.fixture(4),pg_temp.fixture(20),pg_temp.fixture(251),
  (select id from public.enrolments where order_id=pg_temp.order_id('manual')));
select pg_temp.assert((select status='approved' from public.enrolments where order_id=pg_temp.order_id('manual')),
  'existing manual approval workflow reused');
select 'ok 7 - administrative reporting and cohort assignment before approval';

set local role service_role;
select pg_temp.apply_state('automatic','evt_partial','partially_refunded',12000,2000);
select pg_temp.apply_state('manual','evt_dispute','disputed',25000,0,'needs_response');
select pg_temp.apply_state('manual','evt_won','paid',25000,0,'won');
reset role;
select pg_temp.assert((select a.status='suspended' from public.access_entitlements a join public.enrolments e on a.enrolment_id=e.id
  where e.order_id=pg_temp.order_id('automatic')),'partial refund suspends access');
select pg_temp.assert((select a.status='suspended' from public.access_entitlements a join public.enrolments e on a.enrolment_id=e.id
  where e.order_id=pg_temp.order_id('manual')),'a won dispute awaits staff review');
set local role authenticated;
select pg_temp.actor(2,'aal2');
select public.lms_checkout_admin('review',pg_temp.order_id('manual'),'{}');
select pg_temp.assert((select net_minor='35000' and refunded_minor='2000' and disputes=0 from public.lms_checkout_totals()),
  'net of confirmed refunds by currency');
select pg_temp.actor(1,'aal2');
select public.lms_checkout_admin('access_policy',pg_temp.fixture(1),'{"policy":"revoke"}');
set local role service_role;
select pg_temp.apply_state('automatic','evt_refund','refunded',12000,12000);
select pg_temp.apply_state('automatic','evt_late_success','paid',12000);
reset role;
select pg_temp.assert((select a.status='revoked' from public.access_entitlements a join public.enrolments e on a.enrolment_id=e.id
  where e.order_id=pg_temp.order_id('automatic')),'full refund permanently revokes under configured policy and late events do not reopen');
select 'ok 8 - refund, dispute, review, revocation and refund-net reporting';

set local role authenticated;
select pg_temp.actor(5);
select set_config('lms_checkout_tests.rejected',public.lms_checkout_prepare(pg_temp.fixture(10),pg_temp.fixture(22),'','Learner Two',25000,true,pg_temp.fixture(250))::text,true);
set local role service_role;
select pg_temp.assert(public.lms_checkout_attach(pg_temp.order_id('rejected'),'cs_test_rejected'),'link independent purchase');
select pg_temp.apply_state('rejected','evt_rejected_paid','paid',25000);
set local role authenticated;
select pg_temp.actor(2,'aal2');
select public.lms_checkout_admin('reject',pg_temp.order_id('rejected'),'{}');
select pg_temp.assert((select status='rejected' from public.enrolments where order_id=pg_temp.order_id('rejected')),'rejection recorded without rewriting payment history');
select pg_temp.assert((select status='succeeded' from public.payments where order_id=pg_temp.order_id('rejected')),'payment stayed separate');
select 'ok 9 - staff rejection does not fabricate a refund';

reset role;
update public.profiles set suspended_at=now() where id=pg_temp.fixture(4);
set local role authenticated;
select pg_temp.actor(4);
select pg_temp.assert((select count(*)=0 from public.lms_checkout_status(current_setting('lms_checkout_tests.ref')::uuid)),'suspended sessions cannot retrieve orders');
select pg_temp.denied($q$select public.lms_checkout_prepare(pg_temp.fixture(10),pg_temp.fixture(220),'','Learner',15000,true)$q$,'42501');
select 'ok 10 - suspended sessions fail closed';

rollback;
