begin;

create table public.checkout_discounts (
  code text primary key check (code ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'),
  offering_id uuid not null references public.offerings(id),
  percent_off integer not null check (percent_off between 1 and 95),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.checkout_orders (
  order_id uuid primary key references public.orders(id),
  programme_id uuid not null references public.programmes(id),
  programme_title text not null,
  course_title text not null,
  cohort_id uuid references public.cohorts(id),
  learner_name text not null check (length(learner_name) between 1 and 120),
  registered_email text not null,
  whatsapp text check (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  subtotal_minor bigint not null,
  discount_code text,
  manual_approval boolean not null,
  access_days integer,
  policy_version text not null,
  accepted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  stripe_session_id text unique check (stripe_session_id ~ '^cs_test_'),
  checkout_state text not null default 'creating' check (checkout_state in
    ('creating','open','processing','failed','expired','paid','partially_refunded','refunded','disputed','dispute_lost')),
  refunded_minor bigint not null default 0 check (refunded_minor between 0 and subtotal_minor),
  dispute_status text,
  receipt_url text,
  review_required boolean not null default false,
  observation bigint not null default 0
);

create sequence lms_private.checkout_observation;
create index checkout_reference_cohort on public.checkout_orders (cohort_id);
create index orders_checkout_scope on public.orders (student_id, offering_id, created_at desc);


create table public.checkout_email_queue (
  order_id uuid primary key references public.checkout_orders(order_id),
  created_at timestamptz not null default now(),
  attempted_at timestamptz,
  attempts integer not null default 0,
  sent_at timestamptz
);

alter table public.checkout_discounts enable row level security;
alter table public.checkout_orders enable row level security;
alter table public.checkout_email_queue enable row level security;
revoke all on public.checkout_discounts,public.checkout_orders,public.checkout_email_queue from public,anon,authenticated;
grant select on public.checkout_orders,public.orders to service_role;

create or replace function lms_private.record_enrolment_approval() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    select coalesce(x.manual_approval,o.manual_approval_required) into strict new.manual_approval_required
    from public.offerings o left join public.checkout_orders x on x.order_id=new.order_id where o.id=new.offering_id;
  elsif (new.student_id,new.offering_id,new.order_id,new.course_id,new.mode,new.manual_approval_required)
      is distinct from (old.student_id,old.offering_id,old.order_id,old.course_id,old.mode,old.manual_approval_required)
    or (new.cohort_id is distinct from old.cohort_id and not (
      new.status='pending' and old.status='pending' and new.mode='instructor_led'
      and exists(select 1 from public.checkout_orders x where x.order_id=old.order_id)
      and (select lms_private.session_allowed() and lms_private.has_permission('enrolment.manage'))
    )) then
    raise exception 'Enrolment identity and approval requirement are immutable' using errcode = '23514';
  end if;

  if new.status = 'approved' and new.manual_approval_required
    and (tg_op = 'INSERT' or old.status <> 'approved' or new.approved_by is distinct from old.approved_by) then
    if new.approved_by is null or new.approved_by = new.student_id or not exists (
      select 1 from public.user_roles u join public.role_permissions r using (role_code)
      where u.user_id = new.approved_by and r.permission_code = 'enrolment.manage'
    ) then
      raise exception 'Manual enrolment approval requires an authorised staff approver' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;
create function lms_private.checkout_catalogue()
returns table (programme_id uuid, programme_title text, summary text, course_title text, offering_id uuid, cohort_id uuid,
  cohort_name text, starts_at timestamptz, delivery public.learning_mode, price_id uuid, currency text, amount_minor bigint,
  manual_approval boolean)
language sql stable security definer set search_path = '' as $$
  select p.id,p.title,p.summary,c.title,o.id,h.id,h.name,h.starts_at,o.mode,r.id,r.currency,r.amount_minor,o.manual_approval_required
  from public.programmes p join public.programme_courses pc on pc.programme_id=p.id
  join public.courses c on c.id=pc.course_id join public.offerings o on o.course_id=c.id
  join public.course_prices r on r.offering_id=o.id left join public.cohorts h on h.offering_id=o.id
  where (select lms_private.session_allowed() and lms_private.has_permission('learning.participate'))
    and p.status='published' and c.status='published' and o.status='published' and r.active
    and r.amount_minor between 1 and 99999999
    and lms_private.course_prerequisites_met((select auth.uid()),c.id)
    and ((o.mode='self_paced' and h.id is null)
      or (o.mode='instructor_led' and h.status='published' and coalesce(h.ends_at,h.starts_at)>now()))
$$;

create function public.lms_checkout_catalogue()
returns table (programme_id uuid, programme_title text, summary text, course_title text, offering_id uuid, cohort_id uuid,
  cohort_name text, starts_at timestamptz, delivery public.learning_mode, price_id uuid, currency text, amount_minor bigint,
  manual_approval boolean)
language sql stable set search_path = '' as $$ select * from lms_private.checkout_catalogue() $$;

create function lms_private.checkout_quote(programme uuid, price uuid, cohort uuid, discount text)
returns table (subtotal_minor bigint, total_minor bigint)
language plpgsql stable security definer set search_path = '' as $$
declare choice record; percent integer := 0;
begin
  select * into choice from lms_private.checkout_catalogue() c
    where c.programme_id=programme and c.price_id=price and c.cohort_id is not distinct from cohort;
  if not found then raise insufficient_privilege; end if;
  if coalesce(discount,'') <> '' then
    select d.percent_off into percent from public.checkout_discounts d
      where d.code=discount and d.offering_id=choice.offering_id and d.active;
    if not found then raise invalid_parameter_value; end if;
  end if;
  return query select choice.amount_minor, greatest(1,choice.amount_minor - (choice.amount_minor*percent/100));
end;
$$;

create function public.lms_checkout_quote(programme uuid, price uuid, discount text, cohort uuid default null)
returns table (subtotal_minor bigint,total_minor bigint)
language sql stable set search_path = '' as $$ select * from lms_private.checkout_quote($1,$2,$4,$3) $$;

create function lms_private.checkout_prepare(programme uuid, price uuid, cohort uuid, discount text, learner text, phone text,
  expected_total bigint, accepted boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); choice record; quote record; account_email text; result uuid;
begin
  if actor is null or not lms_private.session_allowed() then raise insufficient_privilege; end if;
  if accepted is distinct from true or length(coalesce(btrim(learner),'')) not between 1 and 120 or
    (phone is not null and phone !~ '^\+[1-9][0-9]{7,14}$') then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 813));
  select u.email into strict account_email from auth.users u where u.id=actor and u.email_confirmed_at is not null and u.email is not null;
  select * into choice from lms_private.checkout_catalogue() c
    where c.programme_id=programme and c.price_id=price and c.cohort_id is not distinct from cohort;
  if not found then raise insufficient_privilege; end if;
  select o.id into result from public.orders o join public.checkout_orders x on x.order_id=o.id
    where o.student_id=actor and o.offering_id=choice.offering_id and x.cohort_id is not distinct from cohort
      and o.status in ('open','confirmed') order by o.created_at desc limit 1;
  if found then return result; end if;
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
create function public.lms_checkout_prepare(programme uuid, price uuid, discount text, learner text,
  expected_total bigint, accepted boolean, cohort uuid default null, phone text default null)
returns uuid language sql set search_path = '' as $$ select lms_private.checkout_prepare($1,$2,$7,$3,$4,$8,$5,$6) $$;

create function lms_private.checkout_attach(target uuid, session_id text)
returns boolean language sql security definer set search_path='' as $$
  with attached as (
    update public.checkout_orders x set stripe_session_id=session_id,
      checkout_state=case when x.checkout_state='creating' then 'open' else x.checkout_state end
    where x.order_id=target and (x.stripe_session_id is null or x.stripe_session_id=session_id)
    returning 1
  ) select exists(select 1 from attached)
$$;

create function public.lms_checkout_attach(target uuid, session_id text)
returns boolean language sql set search_path='' as $$
  select lms_private.checkout_attach($1,$2)
$$;

create function lms_private.checkout_apply(target uuid, session_id text, event_id text, event_type text,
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

create function public.lms_checkout_apply(target uuid, session_id text, event_id text, event_type text, event_time timestamptz,
  version bigint, snapshot jsonb)
returns void language sql set search_path='' as $$ select lms_private.checkout_apply($1,$2,$3,$4,$5,$6,$7) $$;

create function public.lms_checkout_observation() returns bigint
language sql set search_path='' as $$ select nextval('lms_private.checkout_observation'::regclass) $$;

create or replace function lms_private.auto_approve_order(paid_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if paid_order is null or exists(select 1 from public.checkout_orders x where x.order_id=paid_order and x.review_required)
    or not exists(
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

create function lms_private.checkout_entitlement_duration() returns trigger
language plpgsql security definer set search_path='' as $$
declare length_days integer;
begin
  if new.status<>'active' then return new; end if;
  select x.access_days into length_days from public.enrolments e join public.checkout_orders x on x.order_id=e.order_id
    where e.id=new.enrolment_id;
  if length_days is not null and new.expires_at is null then
    new.expires_at:=new.starts_at+make_interval(days=>length_days);
  end if;
  return new;
end;
$$;
create trigger checkout_entitlement_duration before insert or update of status,starts_at,expires_at on public.access_entitlements
for each row execute function lms_private.checkout_entitlement_duration();

create function lms_private.checkout_email_claim(target uuid)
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
      and lower(u.email)=lower(x.registered_email) and u.email_confirmed_at is not null
    order by q.created_at limit 10 for update of q skip locked
  )
  update public.checkout_email_queue q set attempted_at=now(),attempts=attempts+1
  from candidates c,public.checkout_orders x where c.order_id=q.order_id and x.order_id=q.order_id
  returning q.order_id,x.registered_email
$$;
create function public.lms_checkout_email_claim(target uuid default null) returns table (order_id uuid, recipient text)
language sql set search_path='' as $$ select * from lms_private.checkout_email_claim($1) $$;
create function public.lms_checkout_email_sent(target uuid)
returns void language sql set search_path='' as $$
  update public.checkout_email_queue set sent_at=now() where order_id=target and sent_at is null
$$;

create function lms_private.checkout_admin(operation text, target uuid, fields jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); o public.orders%rowtype; x public.checkout_orders%rowtype;
declare e public.enrolments%rowtype; other uuid;
begin
  if not (select lms_private.session_allowed() and lms_private.has_permission('enrolment.manage')
    and lms_private.has_permission('billing.read')) then raise insufficient_privilege; end if;
  if operation='discount' then
    if not (select lms_private.has_permission('catalogue.manage')) then raise insufficient_privilege; end if;
    insert into public.checkout_discounts(code,offering_id,percent_off,active)
      values(fields->>'code',target,(fields->>'percent')::integer,(fields->>'active')::boolean)
      on conflict(code) do update set offering_id=excluded.offering_id,percent_off=excluded.percent_off,
        active=excluded.active,updated_at=now();
  elsif operation='reconcile_note' then
    if not exists(select 1 from public.checkout_orders where order_id=target) then raise no_data_found; end if;
  elsif operation='access_policy' then
    if not (select lms_private.has_permission('settings.manage')) then raise insufficient_privilege; end if;
    if fields->>'policy' not in ('review','revoke') or fields->>'policy' is null then raise invalid_parameter_value; end if;
    insert into public.platform_settings(key,value) values('billing_access_policy',to_jsonb(fields->>'policy'))
      on conflict(key) do update set value=excluded.value,updated_at=now();
  else
    select * into strict o from public.orders where id=target for update;
    select * into strict x from public.checkout_orders where order_id=target for update;
    select * into e from public.enrolments where order_id=target for update;
    if o.student_id=actor then raise insufficient_privilege; end if;
    if operation='reject' then
      if e.status is distinct from 'pending'::public.enrolment_state then raise check_violation; end if;
      update public.enrolments set status='rejected' where id=e.id;
      update public.checkout_orders set review_required=true where order_id=target;
    elsif operation='cohort' then
      other:=(fields->>'cohort')::uuid;
      if e.status is distinct from 'pending'::public.enrolment_state or e.mode<>'instructor_led'
        or not exists(select 1 from public.cohorts c where c.id=other and c.offering_id=e.offering_id and c.status='published')
      then raise check_violation; end if;
      update public.enrolments set cohort_id=other where id=e.id;
    elsif operation='review' then
      if x.checkout_state<>'paid' or x.refunded_minor<>0 or not x.review_required
        or e.status is distinct from 'approved'::public.enrolment_state then raise check_violation; end if;
      update public.access_entitlements set status='active' where enrolment_id=e.id and status='suspended'
        and (expires_at is null or expires_at>now());
      if not found then raise check_violation; end if;
      update public.checkout_orders set review_required=false where order_id=target;
    elsif operation='revoke' then
      if not x.review_required or e.id is null then raise check_violation; end if;
      update public.access_entitlements set status='revoked' where enrolment_id=e.id and status<>'revoked';
      if e.status='pending' then update public.enrolments set status='rejected' where id=e.id; end if;
    else raise invalid_parameter_value;
    end if;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
    values(actor,'checkout.'||operation,case when operation='discount' then 'offering' when operation='access_policy' then 'platform_settings' else 'order' end,target);
end;
$$;
create function public.lms_checkout_admin(operation text, target uuid, fields jsonb)
returns void language sql set search_path='' as $$ select lms_private.checkout_admin($1,$2,$3) $$;

create function lms_private.checkout_totals()
returns table (currency text,gross_minor text,refunded_minor text,net_minor text,disputes bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  if not (select lms_private.session_allowed() and lms_private.has_permission('billing.read')) then raise insufficient_privilege; end if;
  return query select o.currency,sum(o.total_minor)::text,sum(x.refunded_minor)::text,
    (sum(o.total_minor)-sum(x.refunded_minor))::text,count(*) filter(where x.checkout_state in ('disputed','dispute_lost'))
    from public.orders o join public.checkout_orders x on x.order_id=o.id where o.status='confirmed'
    group by o.currency order by o.currency;
end;
$$;
create function public.lms_checkout_totals() returns table (currency text,gross_minor text,refunded_minor text,net_minor text,disputes bigint)
language sql stable set search_path='' as $$ select * from lms_private.checkout_totals() $$;

create function lms_private.checkout_close_unlinked(target uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.orders where id=target and status='open' for update;
  if not found then return; end if;
  update public.checkout_orders set checkout_state='expired'
    where order_id=target and stripe_session_id is null and checkout_state='creating' and expires_at<now()+interval '30 minutes';
  if found then update public.orders set status='cancelled' where id=target; end if;
end;
$$;
create function public.lms_checkout_close_unlinked(target uuid)
returns void language sql set search_path='' as $$ select lms_private.checkout_close_unlinked($1) $$;

create function lms_private.checkout_event_failed(event_id text,event_type text,event_time timestamptz)
returns void language sql security definer set search_path='' as $$
  insert into public.payment_events(provider,provider_event_id,event_type,occurred_at,processing_error_code)
    values('stripe',event_id,event_type,event_time,'sandbox_reconciliation_pending')
    on conflict(provider,provider_event_id) do nothing
$$;
create function public.lms_checkout_event_failed(event_id text,event_type text,event_time timestamptz)
returns void language sql set search_path='' as $$ select lms_private.checkout_event_failed($1,$2,$3) $$;

revoke all on function lms_private.checkout_close_unlinked(uuid),public.lms_checkout_close_unlinked(uuid),
  lms_private.checkout_event_failed(text,text,timestamptz),public.lms_checkout_event_failed(text,text,timestamptz) from public,anon,authenticated;
grant execute on function lms_private.checkout_close_unlinked(uuid),public.lms_checkout_close_unlinked(uuid),
  lms_private.checkout_event_failed(text,text,timestamptz),public.lms_checkout_event_failed(text,text,timestamptz) to service_role;

create function lms_private.checkout_admin_list(needle text,filter_state text,page_index integer, alphabet boolean)
returns table (reference uuid,programme text,checkout_state text,currency text,total_minor bigint,created_at timestamptz,total bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  if not (select lms_private.session_allowed() and lms_private.has_permission('billing.read')) then raise insufficient_privilege; end if;
  if length(coalesce(needle,''))>120 or length(coalesce(filter_state,''))>40 or page_index is null
    or page_index not between 1 and 100000 then raise invalid_parameter_value; end if;
  return query with matches as (
    select o.reference,x.programme_title,x.checkout_state,o.currency,o.total_minor,o.created_at
    from public.orders o join public.checkout_orders x on x.order_id=o.id
    where (coalesce(needle,'')='' or strpos(lower(o.reference::text||' '||x.programme_title),lower(needle))>0)
      and (coalesce(filter_state,'')='' or x.checkout_state=filter_state)
  ), page_rows as (
    select * from matches m order by case when alphabet then lower(m.programme_title) end,m.created_at desc,m.reference
    limit 20 offset (page_index-1)*20
  )
  select p.reference,p.programme_title,p.checkout_state,p.currency,p.total_minor,p.created_at,t.count
  from (select count(*) from matches) t left join page_rows p on true
  order by case when alphabet then lower(p.programme_title) end,p.created_at desc,p.reference;
end;
$$;
create function public.lms_checkout_admin_list(needle text,filter_state text,page_index integer,alphabet boolean)
returns table (reference uuid,programme text,checkout_state text,currency text,total_minor bigint,created_at timestamptz,total bigint)
language sql stable set search_path='' as $$ select * from lms_private.checkout_admin_list($1,$2,$3,$4) $$;

create function lms_private.checkout_discounts_admin()
returns table (code text,offering_id uuid,percent_off integer,active boolean)
language sql stable security definer set search_path='' as $$
  select d.code,d.offering_id,d.percent_off,d.active from public.checkout_discounts d
  where (select lms_private.session_allowed() and lms_private.has_permission('catalogue.manage'))
  order by d.code limit 100
$$;
create function public.lms_checkout_discounts_admin()
returns table (code text,offering_id uuid,percent_off integer,active boolean)
language sql stable set search_path='' as $$ select * from lms_private.checkout_discounts_admin() $$;

revoke all on function lms_private.checkout_admin_list(text,text,integer,boolean),public.lms_checkout_admin_list(text,text,integer,boolean),
  lms_private.checkout_discounts_admin(),public.lms_checkout_discounts_admin() from public,anon,authenticated;
grant execute on function lms_private.checkout_admin_list(text,text,integer,boolean),public.lms_checkout_admin_list(text,text,integer,boolean),
  lms_private.checkout_discounts_admin(),public.lms_checkout_discounts_admin() to authenticated;

create function lms_private.checkout_order_links(purchase_references uuid[])
returns table (reference uuid)
language sql stable security definer set search_path='' as $$
  select o.reference from public.orders o join public.checkout_orders x on x.order_id=o.id
  where o.student_id=(select auth.uid()) and (select lms_private.session_allowed())
    and cardinality(purchase_references)<=30 and o.reference=any(purchase_references)
$$;
create function public.lms_checkout_order_links(purchase_references uuid[])
returns table (reference uuid)
language sql stable set search_path='' as $$ select * from lms_private.checkout_order_links($1) $$;
revoke all on function lms_private.checkout_order_links(uuid[]),public.lms_checkout_order_links(uuid[]) from public,anon,authenticated;
grant execute on function lms_private.checkout_order_links(uuid[]),public.lms_checkout_order_links(uuid[]) to authenticated;

create function lms_private.checkout_status(purchase_reference uuid)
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
  where o.reference=purchase_reference and (select lms_private.session_allowed())
    and (o.student_id=(select auth.uid()) or (select lms_private.has_permission('billing.read')))
$$;
create function public.lms_checkout_status(purchase_reference uuid)
returns table (order_id uuid, reference uuid, programme text, course text, cohort text, mode public.learning_mode,
  learner text, email text, currency text, total_minor bigint, refunded_minor bigint, checkout_state text,
  enrolment_status public.enrolment_state, entitlement_status public.entitlement_state, review_required boolean,
  receipt_url text, dispute_status text, offering_id uuid, enrolment_id uuid)
language sql stable set search_path='' as $$ select * from lms_private.checkout_status($1) $$;

revoke all on function lms_private.checkout_status(uuid),public.lms_checkout_status(uuid) from public,anon,authenticated;
grant execute on function lms_private.checkout_status(uuid),public.lms_checkout_status(uuid) to authenticated;

-- Functions used only by the trusted Stripe webhook or restricted server reconciliation.
revoke all on function lms_private.checkout_attach(uuid,text),public.lms_checkout_attach(uuid,text),
  lms_private.checkout_apply(uuid,text,text,text,timestamptz,bigint,jsonb),public.lms_checkout_apply(uuid,text,text,text,timestamptz,bigint,jsonb),
  public.lms_checkout_observation(),lms_private.checkout_email_claim(uuid),public.lms_checkout_email_claim(uuid),
  public.lms_checkout_email_sent(uuid),lms_private.checkout_entitlement_duration() from public,anon,authenticated;
grant usage on schema lms_private to service_role;
grant usage on sequence lms_private.checkout_observation to service_role;
grant select,update on public.checkout_email_queue to service_role;
grant execute on function lms_private.checkout_attach(uuid,text),public.lms_checkout_attach(uuid,text),
  lms_private.checkout_apply(uuid,text,text,text,timestamptz,bigint,jsonb),public.lms_checkout_apply(uuid,text,text,text,timestamptz,bigint,jsonb),
  public.lms_checkout_observation(),lms_private.checkout_email_claim(uuid),public.lms_checkout_email_claim(uuid),
  public.lms_checkout_email_sent(uuid) to service_role;

revoke all on function lms_private.checkout_catalogue(),public.lms_checkout_catalogue(),
  lms_private.checkout_quote(uuid,uuid,uuid,text),public.lms_checkout_quote(uuid,uuid,text,uuid),
  lms_private.checkout_prepare(uuid,uuid,uuid,text,text,text,bigint,boolean),
  public.lms_checkout_prepare(uuid,uuid,text,text,bigint,boolean,uuid,text),
  lms_private.checkout_admin(text,uuid,jsonb),public.lms_checkout_admin(text,uuid,jsonb),
  lms_private.checkout_totals(),public.lms_checkout_totals() from public,anon,authenticated;
grant execute on function lms_private.checkout_catalogue(),public.lms_checkout_catalogue(),
  lms_private.checkout_quote(uuid,uuid,uuid,text),public.lms_checkout_quote(uuid,uuid,text,uuid),
  lms_private.checkout_prepare(uuid,uuid,uuid,text,text,text,bigint,boolean),
  public.lms_checkout_prepare(uuid,uuid,text,text,bigint,boolean,uuid,text),
  lms_private.checkout_admin(text,uuid,jsonb),public.lms_checkout_admin(text,uuid,jsonb),
  lms_private.checkout_totals(),public.lms_checkout_totals() to authenticated;

commit;
