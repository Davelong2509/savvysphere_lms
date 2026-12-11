# Phase 11 security and release audit

**Release decision: hold production.** The app builds and runs against an isolated PostgreSQL environment. Hosted acceptance requires a separate Supabase project and verified provider configuration. Live card payments are disabled.

## Verification evidence

| Area | Evidence and scope |
| --- | --- |
| Source and build | ESLint with zero warnings, TypeScript, 41 Vitest tests and a Next.js production build passed. The installed lockfile returned zero known advisories in `npm audit`. A high-confidence pattern scan of tracked source found no matching Stripe or Supabase secret strings. Neither check covers every credential pattern or application weakness. Treat any earlier credential shared outside its secret store as exposed and rotate it. |
| Database | 58 PostgreSQL checks passed after replaying all migrations and running the guarded development seed twice. Covered account/session and role restrictions, learner/course/cohort isolation, Storage policy boundaries, payment reconciliation and idempotency, invitation expiry, grades, certificates, Zoom access and job leases, and privacy request permissions. Uses a local Auth and Storage schema shim. |
| Browser | 30 Playwright tests passed across desktop, tablet and mobile viewports, including fixture workflows and routes that deny missing credentials. Additional local browser journeys used real Next.js, PostgREST and PostgreSQL with synthetic signed sessions. Passed both learning paths, cross-cohort denial, grading, separate staff payment approval and personal invitation generation, private PDF, public certificate verification and revocation. No external messages, meetings or charges were created. |
| Data handling | Owner-scoped no-store account summary, audited access/erasure queue, private Storage policy checks, assignment quarantine and server-side video controls. Tests cover known entitlement and cohort boundaries. Customer-data exports and deletion across providers remain operator procedures. |

## Security findings and changes

| Priority | Finding | Resolution or release gate |
| --- | --- | --- |
| High | A branch preview could be configured with the current LMS database and send real email | The staging branch requires an explicit matching project reference before Auth or the service client initialise. Staging network email is allowlisted. Independently verify that the configured ref differs from other environments. Configure Auth SMTP separately and start transactional jobs in capture mode. |
| High | Sign-in, password recovery and checkout needed application-level abuse controls | Added atomic, HMAC-keyed counters with inactive record cleanup. The key is required to pass staging readiness. Apply separate ingress/global controls and validate hosted Auth/provider rate policies. |
| High | Zoom and Resend webhook bodies could be read without a request size limit | Added bounded stream reading and an early size rejection. The original signature verification stays in place. Test provider retries, real signed payloads and rejected signatures in staging. |
| High | Hosted access controls and revocation lack release evidence | Local tests cover weak staff MFA, cross-student and cross-cohort denial, suspended accounts, entitlements and anonymous APIs. Hosted tests must prove the same with real Auth cookies and Storage and verify video token behaviour after expiry and suspension. Signed media URLs can remain usable until their short expiry. |
| High | Learners and Academy operators lacked an in-product privacy workflow | Added learner requests and account summary, plus super admin review. Full data access and erasure still require policy approval, provider procedures and a staging rehearsal. |
| Medium | Payment approval and personal onboarding needed distinct staff actions | The payment workspace can approve without delivery and generate a short-lived onboarding link for staff to share privately. Provider email remains subject to its own setup and approval. |
| Medium | Browser and request controls | Reviewed Server Action form validation, no-store responses, React's escaped text rendering, upload validation and SQL RPC parameters. Added clickjacking, object and frame restrictions. Still assess recognised browser CSRF/origin protection in the hosted topology, rich-content contexts and a nonce-based script policy in report-only mode. No independent penetration test was performed. |

## Performance review and remaining limits

The local production build emitted roughly 1.0 MB of JavaScript chunks before compression across all routes. The largest raw chunk was about 260 KB. These are build sizes, not a per-route mobile transfer measurement. Guarded workspaces render on demand. App paths do not cache private learner responses. Stripe readiness now caches a short-lived boolean by sandbox configuration and avoids repeated availability calls; it caches no checkout or learner records. Existing list queries are bounded and tenant-filtered, and existing indexes cover core cohort, entitlement and payment lookup paths. A production-like dataset and representative query plans remain necessary before selecting additional indexes or service tiers. Existing large-video uploads use resumable transfer and recording imports use a worker. Measure hosted latency and throughput with realistic media and parallel load. Current assignment submission supports one file up to 3 MiB, with a configured scanner needed to release it from quarantine.

Browser coverage includes core workspace layouts and selected interactive flows. Full page-by-page visual review, keyboard and assistive technology review, and physical device media checks remain open. WCAG 2.2 AA conformance has not been established. No configured observability or backup recovery drill ran on hosted infrastructure.

## Production readiness sign-off

- [x] Local lint, TypeScript, unit, database, browser and production build checks.
- [ ] Isolated staging project, production-like Vercel Preview and bearer readiness response.
- [ ] Real Stripe sandbox and email invitation/password creation for both paths, including refund, delay and duplicate events.
- [ ] Hosted Auth, Bunny, Zoom, Supabase Storage, scanner and transactional email acceptance.
- [ ] Desktop, tablet and physical mobile review plus accessibility and load verification.
- [ ] Privacy approvals, retention and backup restore drill, alerting and incident owners.
- [ ] Review and resolve all release-blocking findings. Obtain Academy approval before production deployment or live payments.

[Integration checklist and recovery runbook](STAGING.md) · [Privacy procedures](PRIVACY_OPERATIONS.md)
