begin;

create function pg_temp.fixture(n integer) returns uuid language sql immutable
as $$ select ('00000000-0000-4600-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.assert(condition boolean, label text) returns void language plpgsql as $$
begin
  if condition is distinct from true then raise exception 'Failed assertion: %',label; end if;
end;
$$;
create function pg_temp.actor(n integer, assurance text, session_no integer) returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture(n),'role','authenticated',
    'session_id',pg_temp.fixture(session_no),'aal',assurance,'user_metadata',jsonb_build_object('role','admin'))::text,true)
$$;
create function pg_temp.expect_error(statement text, expected text) returns void language plpgsql as $$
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

insert into auth.users(id,email,aud,role,created_at,updated_at)
values(pg_temp.fixture(8),'lms-new-account@example.invalid','authenticated','authenticated',now(),now());
insert into auth.users(id,email,aud,role,email_confirmed_at,created_at,updated_at)
values(pg_temp.fixture(9),'lms-confirmed-account@example.invalid','authenticated','authenticated',now(),now(),now());
insert into auth.sessions(id,user_id)
select pg_temp.fixture(100+n),pg_temp.fixture(n) from generate_series(1,9) n;
insert into auth.sessions(id,user_id,not_after)
values(pg_temp.fixture(999),pg_temp.fixture(4),now()-interval '1 minute');

select '1..8';
set local role authenticated;
do $$
begin
  perform pg_temp.actor(8,'aal1',108);
  perform pg_temp.assert((select count(*)=0 from public.lms_auth_context()),'unconfirmed identity');
  perform pg_temp.assert((select count(*)=0 from public.lessons),'unconfirmed direct read');
  perform pg_temp.actor(9,'aal1',109);
  perform pg_temp.assert((select role_codes=array['student'] from public.lms_auth_context()),'registration role only');
  perform pg_temp.assert((select count(*)=0 from public.lessons),'registration grants no course access');
  perform pg_temp.expect_error($q$select public.lms_manage_account(pg_temp.fixture(2),pg_temp.fixture(4),'suspend')$q$,'42501');
  perform pg_temp.expect_error($q$select public.lms_approve_enrolment(pg_temp.fixture(2),pg_temp.fixture(9),pg_temp.fixture(21))$q$,'42501');
  perform pg_temp.expect_error($q$select public.lms_invitation_state(repeat('a',64))$q$,'42501');
end;
$$;
select 'ok 1 - verified registration and staff API grants';

do $$
begin
  perform pg_temp.actor(4,'aal1',105);
  perform pg_temp.assert((select count(*)=0 from public.lessons),'foreign session ID');
  perform pg_temp.actor(4,'aal1',999);
  perform pg_temp.assert((select count(*)=0 from public.lessons),'expired session ID');
  perform pg_temp.actor(4,'aal1',104);
  perform pg_temp.assert((select count(*)=1 from public.lessons),'active cohort lesson');
  perform pg_temp.assert((select count(*)=0 from public.lessons where id=pg_temp.fixture(42)),'cohort B lesson unknown by direct ID');
  perform pg_temp.assert((select count(*)=0 from public.profiles where id=pg_temp.fixture(5)),'foreign profile unknown by direct ID');
end;
$$;
select 'ok 2 - session identity, expiry and individual resource isolation';

do $$
begin
  perform pg_temp.actor(2,'aal1',102);
  perform pg_temp.assert((select strong_required and not aal2 from public.lms_auth_context()),'admin must step up');
  perform pg_temp.assert((select count(*)=0 from public.enrolments),'AAL1 admin denied through Data API');
  perform pg_temp.actor(2,'aal2',102);
  perform pg_temp.assert((select count(*)>1 from public.enrolments),'AAL2 admin allowed');
end;
$$;
select 'ok 3 - administrators require MFA on database access';

reset role;
insert into auth.mfa_factors(id,user_id,friendly_name,factor_type,status,secret,created_at,updated_at)
values(pg_temp.fixture(200),pg_temp.fixture(4),'Fixture authenticator','totp','verified','local-fixture-secret',now(),now());
set local role authenticated;
do $$
begin
  perform pg_temp.actor(4,'aal1',104);
  perform pg_temp.assert((select strong_required from public.lms_auth_context()),'student opted into MFA');
  perform pg_temp.assert((select count(*)=0 from public.lessons),'AAL1 MFA learner denied');
  perform pg_temp.actor(4,'aal2',104);
  perform pg_temp.assert((select count(*)=1 from public.lessons),'AAL2 MFA learner allowed');
end;
$$;
select 'ok 4 - enrolled learner MFA enforced';

set local role service_role;
do $$
begin
  perform public.lms_manage_account(pg_temp.fixture(2),pg_temp.fixture(4),'suspend');
  perform pg_temp.expect_error($q$select public.lms_manage_account(pg_temp.fixture(2),pg_temp.fixture(1),'suspend')$q$,'42501');
  perform pg_temp.expect_error($q$select public.lms_manage_account(pg_temp.fixture(4),pg_temp.fixture(5),'suspend')$q$,'42501');
end;
$$;
set local role authenticated;
do $$
begin
  perform pg_temp.actor(4,'aal2',104);
  perform pg_temp.assert((select count(*)=0 from public.lessons),'suspension revokes previously valid token');
end;
$$;
set local role service_role;
select public.lms_manage_account(pg_temp.fixture(2),pg_temp.fixture(4),'restore');
set local role authenticated;
do $$
begin
  perform pg_temp.actor(4,'aal2',104);
  perform pg_temp.assert((select count(*)=0 from public.lessons),'restore cannot revive prior session');
end;
$$;
select 'ok 5 - suspension and restoration enforce session revocation';

reset role;
update public.payments set status='pending' where id=pg_temp.fixture(61);
set local role service_role;
do $$
begin
  perform pg_temp.expect_error($q$select public.lms_approve_enrolment(pg_temp.fixture(2),pg_temp.fixture(6),pg_temp.fixture(20),pg_temp.fixture(51),pg_temp.fixture(73))$q$,'23514');
  perform pg_temp.expect_error($q$select public.lms_approve_enrolment(pg_temp.fixture(2),pg_temp.fixture(6),pg_temp.fixture(20),pg_temp.fixture(51))$q$,'23505');
  perform pg_temp.expect_error($q$select public.lms_issue_invitation(pg_temp.fixture(2),pg_temp.fixture(73),repeat('b',64))$q$,'42501');
end;
$$;
reset role;
update public.payments set status='succeeded' where id=pg_temp.fixture(61);
set local role service_role;
do $$
begin
  perform pg_temp.assert(public.lms_approve_enrolment(pg_temp.fixture(2),pg_temp.fixture(6),pg_temp.fixture(20),pg_temp.fixture(51),pg_temp.fixture(73))=pg_temp.fixture(73), 'verified payment can be separately approved');
  perform pg_temp.assert((select count(*)=1 from public.access_entitlements where enrolment_id=pg_temp.fixture(73) and status='active'),'approval activates entitlement');
  perform pg_temp.assert((select user_id=pg_temp.fixture(6) from public.lms_lookup_account(pg_temp.fixture(2),'LMS-FIXTURE-6@EXAMPLE.INVALID')),'lookup reuses normalized account');
  perform 1 from public.lms_issue_invitation(pg_temp.fixture(2),pg_temp.fixture(73),repeat('b',64));
  perform pg_temp.assert(public.lms_invitation_state(repeat('b',64))='sign_in','existing account must sign in');
  perform pg_temp.assert((select count(*)=0 from public.lms_claim_invitation(repeat('b',64),pg_temp.fixture(5))),'different account cannot claim');
  perform pg_temp.assert((select count(*)=0 from public.lms_claim_invitation(repeat('b',64))),'existing account cannot claim anonymously');
  perform pg_temp.assert((select count(*)=1 and not bool_or(needs_password) from public.lms_claim_invitation(repeat('b',64),pg_temp.fixture(6))),'existing learner claims with own identity');
  perform pg_temp.assert((select count(*)=0 from public.lms_claim_invitation(repeat('b',64),pg_temp.fixture(6))),'single use');
end;
$$;
select 'ok 6 - paid approval, duplicate prevention and existing-account onboarding';

do $$
declare e uuid; invite uuid;
begin
  e := public.lms_approve_enrolment(pg_temp.fixture(2),pg_temp.fixture(8),pg_temp.fixture(21));
  select invitation_id into invite from public.lms_issue_invitation(pg_temp.fixture(2),e,repeat('c',64));
  perform pg_temp.assert(public.lms_invitation_state(repeat('c',64))='set_password','unverified passwordless account eligible');
  perform pg_temp.expect_error(format('select public.lms_issue_invitation(%L,%L,%L)',pg_temp.fixture(2),e,repeat('d',64)),'23514');
  update public.invitations set created_at=now()-interval '2 days', expires_at=now()-interval '1 day' where id=invite;
  perform pg_temp.assert(public.lms_invitation_state(repeat('c',64)) is null,'expired bearer denied');
  perform 1 from public.lms_issue_invitation(pg_temp.fixture(2),e,repeat('d',64));
  perform pg_temp.assert((select revoked_at is not null from public.invitations where id=invite),'resend revokes earlier bearer');
  perform pg_temp.assert((select count(*)=1 and bool_and(needs_password) from public.lms_claim_invitation(repeat('d',64))),'new account claims once');
end;
$$;
select 'ok 7 - passwordless invitations, expiry, resend throttling and revocation';

do $$
begin
  perform public.lms_manage_account(pg_temp.fixture(2),pg_temp.fixture(9),'add_instructor');
  perform public.lms_manage_account(pg_temp.fixture(2),pg_temp.fixture(9),'assign_cohort',pg_temp.fixture(51));
end;
$$;
set local role authenticated;
do $$
begin
  perform pg_temp.actor(9,'aal1',109);
  perform pg_temp.assert((select count(*)=1 and bool_and(id=pg_temp.fixture(51)) from public.cohorts),'instructor sees only assigned cohort');
end;
$$;
set local role service_role;
select public.lms_manage_account(pg_temp.fixture(2),pg_temp.fixture(9),'remove_instructor');
set local role authenticated;
do $$
begin
  perform pg_temp.actor(9,'aal1',109);
  perform pg_temp.assert((select count(*)=0 from public.cohorts),'removed instructor immediately loses cohort access');
end;
$$;
select 'ok 8 - instructor scope and immediate role removal';
rollback;
