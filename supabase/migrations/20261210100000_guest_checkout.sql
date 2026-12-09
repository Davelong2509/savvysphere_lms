begin;

alter table public.orders alter column student_id drop not null;
alter table public.checkout_orders add column guest_digest text check (guest_digest ~ '^[a-f0-9]{64}$');
create index checkout_guest_browser on public.checkout_orders (guest_digest) where guest_digest is not null;
create index checkout_contact on public.checkout_orders (lower(registered_email));

create function lms_private.guest_catalogue()
returns table (programme_id uuid, programme_title text, summary text, course_title text, offering_id uuid, cohort_id uuid,
  cohort_name text, starts_at timestamptz, delivery public.learning_mode, price_id uuid, currency text, amount_minor bigint,
  manual_approval boolean)
language sql stable security definer set search_path = '' as $$
  select p.id,p.title,p.summary,c.title,o.id,h.id,h.name,h.starts_at,o.mode,r.id,r.currency,r.amount_minor,o.manual_approval_required
  from public.programmes p join public.programme_courses pc on pc.programme_id=p.id
  join public.courses c on c.id=pc.course_id join public.offerings o on o.course_id=c.id
  join public.course_prices r on r.offering_id=o.id left join public.cohorts h on h.offering_id=o.id
  where p.status='published' and c.status='published' and o.status='published' and r.active
    and r.amount_minor between 1 and 99999999
    and lms_private.course_prerequisites_met(null,c.id)
    and ((o.mode='self_paced' and h.id is null)
      or (o.mode='instructor_led' and h.status='published' and coalesce(h.ends_at,h.starts_at)>now()))
$$;


create function public.lms_guest_catalogue()
returns table(programme_id uuid, programme_title text, summary text, course_title text, offering_id uuid, cohort_id uuid,
  cohort_name text, starts_at timestamptz, delivery public.learning_mode, price_id uuid, currency text, amount_minor bigint,
  manual_approval boolean)
language sql stable set search_path='' as $$ select * from lms_private.guest_catalogue() $$;

create function public.lms_guest_quote(programme uuid, price uuid, discount text, cohort uuid default null)
returns table (subtotal_minor bigint,total_minor bigint)
language sql stable security definer set search_path='' as $$
  select c.amount_minor, greatest(1,c.amount_minor-(c.amount_minor*coalesce(d.percent_off,0)/100))
  from lms_private.guest_catalogue() c
  left join public.checkout_discounts d on d.code=discount and d.offering_id=c.offering_id and d.active
  where c.programme_id=programme and c.price_id=price and c.cohort_id is not distinct from cohort
    and (coalesce(discount,'')='' or d.code is not null)
$$;

create function public.lms_guest_prepare(programme uuid, price uuid, discount text, learner text,
  email text, browser_digest text, expected_total bigint, accepted boolean, cohort uuid default null, phone text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare choice record; quote record; result uuid; previous_digest text;
declare contact_email text := lower(btrim(email));
begin
  if contact_email is null or length(contact_email)>254 or contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or browser_digest is null or browser_digest !~ '^[a-f0-9]{64}$'
    or accepted is distinct from true or length(coalesce(btrim(learner),'')) not between 1 and 120
    or (phone is not null and phone !~ '^\+[1-9][0-9]{7,14}$') then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended(contact_email,813));
  perform pg_advisory_xact_lock(hashtextextended(browser_digest,814));
  select * into strict choice from lms_private.guest_catalogue() c
    where c.programme_id=programme and c.price_id=price and c.cohort_id is not distinct from cohort;
  select o.id,x.guest_digest into result,previous_digest
  from public.orders o join public.checkout_orders x on x.order_id=o.id
  where lower(x.registered_email)=contact_email and o.offering_id=choice.offering_id
    and x.cohort_id is not distinct from cohort and o.status in ('open','confirmed')
  order by o.created_at desc limit 1;
  if found then
    if previous_digest=browser_digest then return result; end if;
    raise unique_violation;
  end if;
  if exists(select 1 from public.enrolments e join auth.users u on u.id=e.student_id
    where lower(u.email)=contact_email and e.offering_id=choice.offering_id
      and e.cohort_id is not distinct from cohort and e.status in ('pending','approved')) then raise unique_violation; end if;
  if (select count(*) from public.checkout_orders x
      where x.accepted_at>now()-interval '1 hour' and (lower(x.registered_email)=contact_email or x.guest_digest=browser_digest))>=10
    then raise exception 'Checkout creation limit reached' using errcode='54000'; end if;
  select * into strict quote from public.lms_guest_quote(programme,price,discount,cohort);
  if expected_total is distinct from quote.total_minor then raise check_violation; end if;
  insert into public.orders(offering_id,price_id,currency,total_minor)
    values(choice.offering_id,price,choice.currency,quote.total_minor) returning id into result;
  insert into public.checkout_orders(order_id,programme_id,programme_title,course_title,cohort_id,learner_name,
    registered_email,whatsapp,subtotal_minor,discount_code,manual_approval,access_days,policy_version,expires_at,guest_digest)
  select result,programme,choice.programme_title,choice.course_title,cohort,btrim(learner),contact_email,phone,quote.subtotal_minor,
    nullif(discount,''),choice.manual_approval,o.access_days,'sandbox-2026-12-09',now()+interval '65 minutes',browser_digest
  from public.offerings o where o.id=choice.offering_id;
  return result;
end;
$$;

create function public.lms_guest_paid_account(target uuid)
returns table (recipient text, learner uuid)
language sql stable security definer set search_path='' as $$
  select x.registered_email,u.id from public.checkout_orders x join public.orders o on o.id=x.order_id
  left join auth.users u on lower(u.email)=lower(x.registered_email) and not coalesce(u.is_anonymous,false)
  where x.order_id=target and x.guest_digest is not null and o.student_id is null
    and o.status='confirmed' and x.checkout_state='paid' and not x.review_required
$$;

create function public.lms_guest_bind(target uuid, learner uuid)
returns void language plpgsql security definer set search_path='' as $$
declare saved public.orders%rowtype; checkout public.checkout_orders%rowtype; offering public.offerings%rowtype; enrolment uuid;
begin
  select * into strict saved from public.orders where id=target for update;
  select * into strict checkout from public.checkout_orders where order_id=target for update;
  if saved.student_id is not null or saved.status<>'confirmed' or checkout.guest_digest is null
    or checkout.checkout_state<>'paid' or checkout.review_required then return; end if;
  if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id
    where u.id=learner and lower(u.email)=lower(checkout.registered_email) and not coalesce(u.is_anonymous,false)
      and p.suspended_at is null) then
    update public.checkout_orders set review_required=true where order_id=target;
  else
    select * into strict offering from public.offerings where id=saved.offering_id;
    update public.orders set student_id=learner where id=target;
    insert into public.enrolments(student_id,offering_id,course_id,mode,cohort_id,order_id,manual_approval_required)
      values(learner,saved.offering_id,offering.course_id,offering.mode,checkout.cohort_id,target,checkout.manual_approval)
      on conflict do nothing returning id into enrolment;
    if enrolment is null then update public.checkout_orders set review_required=true where order_id=target; end if;
    perform lms_private.auto_approve_order(target);
    if exists(select 1 from public.enrolments e where e.id=enrolment and e.status='approved') then
      insert into public.checkout_email_queue(order_id) values(target) on conflict do nothing;
      return;
    end if;
  end if;
  insert into public.notifications(recipient_id,kind,message)
    select distinct r.user_id,'payment_review','Verified test payment awaiting review. Reference '||saved.reference::text
    from public.user_roles r where r.role_code in ('admin','super_admin');
end;
$$;

create function public.lms_guest_invitation(target uuid, digest text)
returns uuid language plpgsql security definer set search_path='' as $$
declare enrolment uuid; issued uuid; has_password boolean;
begin
  select e.id, eligibility.has_password into enrolment, has_password
  from public.enrolments e join public.checkout_orders x on x.order_id=e.order_id
  cross join lateral lms_private.invitation_eligibility(e.id) eligibility
  where e.order_id=target and x.checkout_state='paid' and not x.review_required
    and x.guest_digest is not null
    and lower(eligibility.registered_email)=lower(x.registered_email) for update of e;
  if not found then return null; end if;
  if has_password then return '00000000-0000-0000-0000-000000000000'; end if;
  select i.id into issued from public.invitations i where i.enrolment_id=enrolment and i.token_digest=digest
    and i.revoked_at is null and i.accepted_at is null and i.expires_at>now();
  if found then return issued; end if;
  if exists(select 1 from public.invitations i where i.enrolment_id=enrolment
    and (i.token_digest=digest or (i.revoked_at is null and i.expires_at>now()))) then return null; end if;
  insert into public.invitations(enrolment_id,token_digest,expires_at) values(enrolment,digest,now()+interval '24 hours')
    returning id into issued;
  insert into public.audit_logs(action,entity_type,entity_id) values('invitation.issued','enrolment',enrolment);
  return issued;
end;
$$;

create or replace function lms_private.checkout_apply(target uuid, session_id text, event_id text, event_type text,
  event_time timestamptz, version bigint, snapshot jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare o public.orders%rowtype; x public.checkout_orders%rowtype; offering public.offerings%rowtype;
declare pay uuid; enrol uuid; state text := snapshot->>'state'; intent text := snapshot->>'intent';
declare refunded bigint := coalesce((snapshot->>'refunded')::bigint,0); settled timestamptz;
declare existing_e public.enrolment_state; policy text; pay_state public.payment_state;
begin
  select * into strict o from public.orders where id=target for update;
  select * into strict x from public.checkout_orders where order_id=target for update;
  if x.stripe_session_id is distinct from session_id or session_id !~ '^cs_test_' or version <= 0
    or snapshot->>'currency' is distinct from o.currency or (snapshot->>'total')::bigint is distinct from o.total_minor
    or refunded not between 0 and o.total_minor or (intent is not null and intent !~ '^pi_[A-Za-z0-9]+$')
    or state is null or state not in ('open','processing','failed','expired','paid','partially_refunded','refunded','disputed','dispute_lost')
    or (state in ('paid','partially_refunded','refunded','disputed','dispute_lost') and intent is null)
    or (state='partially_refunded' and refunded not between 1 and o.total_minor-1)
    or (state='refunded' and refunded<>o.total_minor) or (state='paid' and refunded<>0) then raise check_violation; end if;

  insert into public.payment_events(provider,provider_event_id,event_type,occurred_at,processed_at)
    values('stripe',event_id,event_type,event_time,now()) on conflict(provider,provider_event_id)
      do update set processed_at=excluded.processed_at,processing_error_code=null where public.payment_events.processed_at is null;
  if not found then return; end if;
  if version<=x.observation then return; end if;
  if o.status='confirmed' and state not in ('paid','partially_refunded','refunded','disputed','dispute_lost') then return; end if;
  if x.checkout_state in ('refunded','dispute_lost') and state not in ('refunded','dispute_lost') then return; end if;
  if refunded<x.refunded_minor then return; end if;

  if intent is not null then
    pay_state:=case state when 'paid' then 'succeeded' when 'partially_refunded' then 'refunded' when 'refunded' then 'refunded'
      when 'disputed' then 'disputed' when 'dispute_lost' then 'disputed' when 'processing' then 'processing'
      when 'failed' then 'failed' when 'expired' then 'failed' else 'pending' end;
    if state in ('paid','partially_refunded','refunded','disputed','dispute_lost') then
      settled:=coalesce((snapshot->>'settled')::timestamptz,now());
    end if;
    if exists(select 1 from public.payments p where p.order_id=target and p.provider='stripe' and p.provider_payment_id<>intent) then
      raise check_violation;
    end if;
    insert into public.payments(order_id,provider,provider_payment_id,currency,amount_minor,status,settled_at)
      values(target,'stripe',intent,o.currency,o.total_minor,pay_state,settled)
      on conflict(provider,provider_payment_id) do update set status=excluded.status,
        settled_at=coalesce(public.payments.settled_at,excluded.settled_at)
      where public.payments.order_id=target returning id into pay;
    if pay is null then raise check_violation; end if;
    update public.payment_events set payment_id=pay where provider='stripe' and provider_event_id=event_id;
  elsif exists(select 1 from public.payments p where p.order_id=target and p.provider='stripe') and state not in ('expired','failed') then
    return;
  end if;

  update public.checkout_orders set checkout_state=state,refunded_minor=refunded,dispute_status=snapshot->>'dispute',
    receipt_url=coalesce(snapshot->>'receipt',x.receipt_url),
    review_required=review_required or state in ('partially_refunded','refunded','disputed','dispute_lost'),
    observation=version where order_id=target;

  if state in ('paid','partially_refunded','refunded','disputed','dispute_lost') then
    update public.orders set status='confirmed' where id=target and status<>'confirmed';
  elsif state='expired' or (state='failed' and snapshot->>'session_status'='complete') then
    update public.orders set status='cancelled' where id=target and status='open';
  end if;

  if state='paid' then
    if x.checkout_state not in ('paid','partially_refunded','refunded','disputed','dispute_lost') then
      if o.student_id is null then
        insert into public.audit_logs(action,entity_type,entity_id) values('payment.test_verified','order',target);
        return;
      end if;
      select * into strict offering from public.offerings where id=o.offering_id;
      insert into public.enrolments(student_id,offering_id,course_id,mode,cohort_id,order_id,manual_approval_required)
        values(o.student_id,o.offering_id,offering.course_id,offering.mode,x.cohort_id,target,x.manual_approval)
        on conflict do nothing returning id into enrol;
      if enrol is null then
        update public.checkout_orders set review_required=true where order_id=target;
      end if;
      select e.status into existing_e from public.enrolments e where e.id=enrol;
      if existing_e='approved' then
        insert into public.checkout_email_queue(order_id) values(target) on conflict do nothing;
      else
        insert into public.notifications(recipient_id,kind,message)
          select distinct r.user_id,'payment_review','Verified test payment awaiting review. Reference '||o.reference::text
          from public.user_roles r where r.role_code in ('admin','super_admin');
      end if;
      insert into public.audit_logs(action,entity_type,entity_id) values('payment.test_verified','order',target);
    end if;
  elsif state in ('partially_refunded','refunded','disputed','dispute_lost') and x.checkout_state is distinct from state then
    select value #>> '{}' into policy from public.platform_settings where key='billing_access_policy';
    update public.access_entitlements a
      set status=case when policy='revoke' and state in ('refunded','disputed','dispute_lost')
        then 'revoked'::public.entitlement_state else 'suspended' end
      from public.enrolments e where e.order_id=target and e.id=a.enrolment_id and
        (a.status='active' or (a.status='suspended' and policy='revoke' and state in ('refunded','disputed','dispute_lost')));
    insert into public.notifications(recipient_id,kind,message)
      select distinct r.user_id,'payment_review','Test payment access review. Reference '||o.reference::text
      from public.user_roles r where r.role_code in ('admin','super_admin');
    insert into public.audit_logs(action,entity_type,entity_id) values('payment.'||state,'order',target);
  end if;
end;
$$;

create or replace function lms_private.checkout_email_claim(target uuid)
returns table (order_id uuid, recipient text)
language sql security definer set search_path='' as $$
  with candidates as (
    select q.order_id from public.checkout_email_queue q join public.checkout_orders x on x.order_id=q.order_id
    join public.enrolments e on e.order_id=q.order_id join public.access_entitlements a on a.enrolment_id=e.id
    join public.profiles p on p.id=e.student_id join auth.users u on u.id=p.id
    where (target is null or q.order_id=target) and q.sent_at is null and q.attempts<12
      and (q.attempted_at is null or q.attempted_at<now()-interval '5 minutes')
      and q.created_at>=now()-interval '23 hours'
      and e.status='approved' and x.checkout_state='paid' and not x.review_required and a.status='active'
      and (a.expires_at is null or a.expires_at>now()) and p.suspended_at is null
      and lower(u.email)=lower(x.registered_email) and (u.email_confirmed_at is not null or x.guest_digest is not null)
    order by q.created_at limit 10 for update of q skip locked
  )
  update public.checkout_email_queue q set attempted_at=now(),attempts=attempts+1
  from candidates c,public.checkout_orders x where c.order_id=q.order_id and x.order_id=q.order_id
  returning q.order_id,x.registered_email
$$;

create function public.lms_guest_status(purchase_reference uuid, browser_digest text)
returns table (order_id uuid, reference uuid, programme text, course text, cohort text, mode public.learning_mode,
  learner text, email text, currency text, total_minor bigint, refunded_minor bigint, checkout_state text,
  enrolment_status public.enrolment_state, entitlement_status public.entitlement_state, review_required boolean,
  receipt_url text, dispute_status text, offering_id uuid, enrolment_id uuid)
language sql stable security definer set search_path='' as $$
  select o.id,o.reference,x.programme_title,x.course_title,h.name,f.mode,x.learner_name,x.registered_email,o.currency,
    o.total_minor,x.refunded_minor,x.checkout_state,e.status,a.status,x.review_required,x.receipt_url,x.dispute_status,o.offering_id,e.id
  from public.orders o join public.checkout_orders x on x.order_id=o.id join public.offerings f on f.id=o.offering_id
  left join public.enrolments e on e.order_id=o.id left join public.access_entitlements a on a.enrolment_id=e.id
  left join public.cohorts h on h.id=coalesce(e.cohort_id,x.cohort_id)
  where o.reference=purchase_reference and x.guest_digest=browser_digest and x.accepted_at>now()-interval '7 days'
$$;
create or replace function lms_private.checkout_prepare(programme uuid, price uuid, cohort uuid, discount text, learner text, phone text,
  expected_total bigint, accepted boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); choice record; quote record; account_email text; result uuid;
begin
  if actor is null or not lms_private.session_allowed() then raise insufficient_privilege; end if;
  if accepted is distinct from true or length(coalesce(btrim(learner),'')) not between 1 and 120 or
    (phone is not null and phone !~ '^\+[1-9][0-9]{7,14}$') then raise invalid_parameter_value; end if;
  
  select u.email into strict account_email from auth.users u where u.id=actor and u.email_confirmed_at is not null and u.email is not null;
  perform pg_advisory_xact_lock(hashtextextended(lower(account_email),813));
  select * into choice from lms_private.checkout_catalogue() c
    where c.programme_id=programme and c.price_id=price and c.cohort_id is not distinct from cohort;
  if not found then raise insufficient_privilege; end if;
  select o.id into result from public.orders o join public.checkout_orders x on x.order_id=o.id
    where o.student_id=actor and o.offering_id=choice.offering_id and x.cohort_id is not distinct from cohort
      and o.status in ('open','confirmed') order by o.created_at desc limit 1;
  if found then return result; end if;
  if exists(select 1 from public.orders o join public.checkout_orders x on x.order_id=o.id
    where lower(x.registered_email)=lower(account_email) and x.guest_digest is not null and o.student_id is null
    and o.offering_id=choice.offering_id and x.cohort_id is not distinct from cohort
    and o.status in ('open','confirmed')) then raise unique_violation; end if;
  if exists(select 1 from public.enrolments e where e.student_id=actor and e.offering_id=choice.offering_id
      and e.cohort_id is not distinct from cohort and e.status in ('pending','approved')) then
    raise unique_violation;
  end if;
  if (select count(*) from public.orders o where o.student_id=actor and o.created_at>now()-interval '1 hour')>=10 then
    raise exception 'Checkout creation limit reached' using errcode='54000';
  end if;
  select * into quote from lms_private.checkout_quote(programme,price,cohort,discount);
  if expected_total is distinct from quote.total_minor then raise check_violation; end if;
  insert into public.orders(student_id,offering_id,price_id,currency,total_minor)
    values(actor,choice.offering_id,price,choice.currency,quote.total_minor) returning id into result;
  insert into public.checkout_orders(order_id,programme_id,programme_title,course_title,cohort_id,learner_name,registered_email,
    whatsapp,subtotal_minor,discount_code,manual_approval,access_days,policy_version,expires_at)
  select result,programme,choice.programme_title,choice.course_title,cohort,btrim(learner),account_email,
    phone,quote.subtotal_minor,nullif(discount,''),choice.manual_approval,o.access_days,'sandbox-2026-12-09',now()+interval '65 minutes'
  from public.offerings o where o.id=choice.offering_id;
  return result;
end;
$$;
revoke all on function public.lms_guest_status(uuid,text), lms_private.guest_catalogue(), public.lms_guest_catalogue(),
  public.lms_guest_quote(uuid,uuid,text,uuid), public.lms_guest_prepare(uuid,uuid,text,text,text,text,bigint,boolean,uuid,text),
  public.lms_guest_paid_account(uuid), public.lms_guest_bind(uuid,uuid), public.lms_guest_invitation(uuid,text)
  from public, anon, authenticated;
grant execute on function public.lms_guest_status(uuid,text), lms_private.guest_catalogue(), public.lms_guest_catalogue(),
  public.lms_guest_quote(uuid,uuid,text,uuid), public.lms_guest_prepare(uuid,uuid,text,text,text,text,bigint,boolean,uuid,text),
  public.lms_guest_paid_account(uuid), public.lms_guest_bind(uuid,uuid), public.lms_guest_invitation(uuid,text) to service_role;

commit;
