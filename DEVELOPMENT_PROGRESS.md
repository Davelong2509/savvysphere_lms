# Development progress

## Phase 7 — Protected Bunny Stream video · 11 December 2026

- Added scoped TUS uploads, processing refresh, thumbnail and caption management, replacement, and detachment in the curriculum editor. Reused existing video asset and lesson link tables.
- Added five-minute signed player URLs behind the existing session, enrolment and lesson checks. Playback reports position and completion using existing progress storage.
- ESLint, TypeScript, 28 Vitest tests and the Next.js build passed. Hosted Bunny acceptance requires an isolated configured library and protected CDN. See [VIDEO.md](VIDEO.md) for acceptance steps and limitations.

### Password reset redirect repair — 11 December 2026

- Supabase Auth had `http://localhost:3000` as its Site URL and no redirect allowlist. Updated the development Site URL to the Vercel Preview and allowed only `/account/reset-password` and `/account/confirm` on that origin. Vercel's Preview `APP_URL` was already correct.
- Updated reset handling to accept both the hosted Supabase default PKCE `code` and the optional custom-template `token_hash` flow. Documented the hosted setup.
- ESLint, TypeScript, all 28 Vitest tests and the production build passed. The external mail send and password change for an individual learner were not attempted; request a fresh reset link to confirm delivery after the configuration change.

## Phase 6 checkout status — 11 December 2026

- Removed the unconditional webhook delivery warning. Checkout now explains that every payment is verified and tutor-led enrolments require Academy approval. Hosted development records previously showed both Stripe success event types processed and two manual enrolments pending without entitlements.
- Lint, TypeScript, all 23 unit tests and the Next.js build passed. Hosted automatic approval, invitation and login, and WhatsApp on a paid confirmation remain acceptance checks before Phase 7.

## Phase 6 guest checkout — 10 December 2026

- Added public, database-backed path selection and order review. The development catalogue shows self-paced at £1 and tutor-led at £2. Returning learners can use their existing accounts.
- The signed Stripe webhook verifies payment before account provisioning. Tutor-led test enrolments wait for staff approval before the invitation can be issued. Guest order status requires the purchasing browser cookie.
- Applied the guest checkout migration to the development database. Verified catalogue prices, approval modes and anonymous denial of direct guest status RPC access. Locally, all seven migrations applied to clean PostgreSQL, all 13 checkout SQL groups and 21 unit tests passed, and lint, TypeScript and build passed.
- Hosted acceptance still requires a real sandbox purchase and an invitation received at a controlled test mailbox. Confirm the Vercel Preview signing secret and Resend settings, and disable public signups in hosted Supabase Auth. Keep Phase 7 gated on hosted acceptance.

### Continue button diagnostics — 10 December 2026

- Reproduced the reported checkout state on the development Preview. The Stripe sandbox API connected and the webhook secret was present, but the private Supabase order/account service returned an error. The continue button was intentionally disabled, so clicking it could not open Stripe or create an order.
- Updated readiness diagnostics to distinguish a rejected server key, missing guest-checkout migration, missing service permission and a general Supabase connection failure. The disabled button now says checkout setup is incomplete and the page gives the matching developer action. Raw provider errors and secrets remain server-side.
- Verified the connected Supabase project contains the guest checkout migrations and that the `service_role` has execute permission on the required account lookup function. The remaining hosted issue is therefore the Preview's server-side Supabase request/key configuration or connectivity; the runtime category will be visible after this commit deploys.
- `npm run verify` passed: ESLint, TypeScript, 23 Vitest tests and the production build. No payment or order was submitted. The actual Stripe sandbox checkout and signed webhook delivery remain unverified.
- Vercel `STRIPE_WEBHOOK_SECRET` is configured only for Preview branch `development`; the Production environment was not changed. The development checkout prices now shown by the live catalogue are £23 self-paced and £303 tutor-led; these are test data, not Academy pricing.

### Checkout connection and workflow clarity — 10 December 2026

- Expanded checkout to show the learner sequence: choose a learning path, pay on Stripe Checkout, wait for a signed payment event, then use an existing account or establish a password from a secure invitation. The selected path explains automatic self-paced approval versus tutor-led approval by Academy staff.
- Replaced the generic disabled-checkout message with separate readiness signals for the Stripe sandbox API, Academy order/account service and webhook signing-secret configuration. Before enabling the continue button, the server makes a read-only Stripe Checkout Sessions list request with the server-held test key and a scoped read-only Supabase service probe. No card data, secret values or account details are returned to the page.
- Verification: `npm run verify` passed (ESLint, TypeScript, 22 Vitest tests and production build). The Playwright live-boundary run passed 7 checks; 1 browser check could not launch because Chromium is not installed in this environment. `git diff --check` passed.
- Limitation: the hosted checkout has not yet completed a real Stripe sandbox payment and accepted webhook delivery. A configured signing secret is not proof that Stripe delivered an event. Invitation email delivery still requires Resend settings and an approved test mailbox. Production remains untouched.
- Earlier Preview observation after commit `a1b1e98`: Stripe sandbox API succeeded while the Academy order/account service did not respond. The signing secret was later added for Preview branch `development`; its presence is configuration only and does not prove webhook delivery.
- The live development catalogue currently labels the sample options as test-only and quotes £23 self-paced / £303 tutor-led. These differ from the £1/£2 values recorded earlier; treat current values as development data, not Academy pricing. No order was submitted during this check.

### Preview build repair — 10 December 2026

- Vercel showed the readiness-diagnostics commit as a failed Preview build. Its `globals.css` began with a truncated-output warning accidentally included during a GitHub API file update; the warning made PostCSS fail at line 2. The tracked stylesheet has been restored from the local source that passes the production build.
- Re-ran `npm run verify`: ESLint, TypeScript, 23 Vitest tests and the Next.js production build all pass. The corrected stylesheet is ready to commit and redeploy to the development Preview.
- No production deployment or test payment was made. After Vercel marks the repaired Preview Ready, inspect the live checkout readiness diagnostic before attempting Stripe. The Supabase service probe and signed webhook still need hosted acceptance.

## Hosted development connection — 9 December 2026

**Status** Connected and deployed on the `development` Preview only. Production remains untouched.

- Paused the explicitly selected `classdues` Supabase project to free a free-plan project slot. It can be restored from Supabase; no data was deleted.
- Created `savvysphere-academy-lms` in the `mevon labs` organization, London (`eu-west-2`), at the current quoted project cost of $0/month. Project ref: `nanqqtevdqntfhkjlagn`.
- Applied all six versioned migrations to the new development database. Verification found 54 public LMS tables with RLS enabled, two private LMS Storage buckets and no persisted development fixtures.
- Configured the Supabase URL, publishable key, server-only key, application URL and test database guard in Vercel Preview for the `development` branch. The Stripe sandbox key and `STRIPE_MODE=test` remain Preview-only.
- Redeployed the latest `development` commit to Vercel Preview. The deployment is Ready and the sign-in form loads with Supabase configuration.
- Corrected the development test fixtures for Supabase Auth's required MFA factor ID and Storage's protected metadata deletion. The dashboard test compares the summary against the live list total so unrelated project accounts do not invalidate the fixture check.

| Check | Result |
| --- | --- |
| Hosted migrations | All six applied successfully to the new development project |
| Hosted SQL security tests | All five suites passed in transactions that were rolled back |
| RLS and Storage checks | 54/54 public tables have RLS; 2/2 LMS buckets are private |
| ESLint, TypeScript, Vitest and production build | Passed; 21 Vitest tests passed |
| Vercel development Preview | Ready after redeployment; sign-in form renders |

**Remaining configuration:** `STRIPE_WEBHOOK_SECRET` is not configured, so Stripe webhook delivery and checkout fulfilment remain unverified. Email delivery, Zoom, Bunny Stream and other provider credentials are also not configured. The `SUPABASE_SECRET_KEY` is held by Vercel and is not committed. No production variables, deployment, merge or live Stripe processing were enabled.

## Phase 6 — Sandbox payments and enrolment · 9 December 2026

**Status** Checkout and fulfilment logic implemented and covered by local tests. Actual Stripe-hosted webhook delivery is not yet independently verified.

- Added signed-in, server-priced Checkout with GBP by default, configured currencies, offering discounts, terms acceptance and test-mode guards.
- Added signed-webhook verification, canonical Stripe reconciliation, durable event idempotency, payment history, test receipts, and optional WhatsApp confirmation.
- Connected verified payment to manual approval or automatic enrolment and expiry. Added administrator notifications, a controlled email queue, refund and dispute access policy, sandbox order search and aggregate exports.

| Check | Result |
| --- | --- |
| PostgreSQL 17.12 | Six migrations applied to a fresh development database. All 42 SQL test groups passed. |
| Lint, TypeScript and Next.js build | Passed |
| Vitest and Playwright | 21 unit tests and 21 browser tests passed. |
| Authenticated browser and signed webhook | Verified purchase, payment delay, duplicate event, receipt, ownership, aggregate report, refund access hold, decline and cancellation with a local Stripe API fixture and real PostgreSQL/PostgREST. |

Hosted Stripe sandbox and Resend acceptance require an isolated configured Supabase project, a Stripe sandbox key and endpoint signing secret, and controlled test mailboxes. The local Stripe fixture does not validate external provider delivery. No production checkout or instalment processing was activated. No hosted migration or deployment was performed.

### Phase 6 verification follow-up — 9 December 2026

- Confirmed the connected Supabase development project is `ACTIVE_HEALTHY` and the authenticated checkout catalogue returns two clearly marked test choices: self-paced at **£1.00 GBP** with automatic approval after verified payment, and tutor-led at **£2.00 GBP** for a future cohort with manual approval. These are development-only records; do not treat them as Academy programme prices.
- Re-ran Vitest (**21 passed**), ESLint, TypeScript and the production build (**passed**). Re-ran the isolated PostgreSQL checkout security suite (**10 test groups passed**), including failed, cancelled, delayed, duplicate and verified payment states, ownership checks, approval separation and refund/dispute handling.
- Opened the deployed `development` checkout route. Anonymous visitors are redirected to sign-in, as intended by the current account-first checkout flow. Signing in by itself never grants paid-course access; the entitlement remains bound to the specific offering and, for tutor-led learning, the selected cohort. Existing students use the same account for later purchases. Guest checkout and post-purchase account creation are not currently implemented.
- The bundled Chromium executable was unavailable in this verification environment, so the browser payment simulation could not be rerun here. Unit and database tests do not verify Stripe’s external delivery. A real test-mode event delivery and matching order status in `/admin/payments` are still required before calling the hosted webhook operational. The Vercel environment value could not be confirmed from this run; keep `STRIPE_WEBHOOK_SECRET` server-side and Preview-only, and do not copy it into source control or chat.
- Supabase’s security advisor reports leaked-password protection disabled. Enable it in the development Auth settings before treating the authentication configuration as release-ready.

## Phase 5 — Student, instructor and administrator dashboards · 9 December 2026

**Status** Implemented and verified against the development database. The dedicated GitHub repository uses the `development` branch for LMS source.

- Built the student workspace around the learner’s selected enrolment, with programme switching, progress, resume, schedule, deadlines, results, materials, announcements, payment history, certificates and support.
- Built instructor review for explicitly assigned cohorts and self-paced courses. Staff can review progress, publish feedback and grades, and open curriculum tools for scheduled classes, announcements and recorded lessons.
- Built the administration portal with real enrolment and payment reporting, operational search, status filtering, sorting and pagination, protected aggregate CSV export, scoped review, certificate operations and Super Administrator settings and audit.
- Introduced Plus Jakarta Sans and Lucide navigation and dashboard icons within the Academy’s plum and warm-neutral design system.

| Check | Result |
| --- | --- |
| PostgreSQL 17.12 | All five migrations applied, the development seed guard held, and 32 SQL test groups passed |
| Lint, TypeScript and Next.js production build | Passed |
| Vitest | 16 passed |
| Playwright | 20 passed across desktop, mobile and anonymous route checks |
| Authenticated browser acceptance | Student, instructor and admin workflows exercised through local PostgREST and PostgreSQL with signed development session fixtures |

Hosted Supabase Auth and Storage acceptance, learner file upload and clearance, Stripe reconciliation and refunds, Zoom import, and Bunny playback remain pending. Administrator account and invitation actions depend on the Supabase server secret and configured transactional email. See [DASHBOARDS.md](DASHBOARDS.md) for reporting definitions, access rules and settings. No hosted database migration, production deployment or merge occurred.

## Phase 4 — Curriculum and cohort management · 9 December 2026

**Status** Implemented on the local `development` branch. The application and PostgreSQL suites passed. Provider acceptance remains pending.

- Added the staff curriculum editor, scoped to administrators and assigned instructors. It manages programme, course, module and lesson records with drag-and-drop and keyboard ordering, publication, covers, prices, approval modes, access duration and prerequisites.
- Added cohort allocation, instructors, schedules, deadlines, announcements and five server-enforced release modes. Automatic approval consumes confirmed, verified internal payment records for eligible offerings.
- Replaced the live learner view with a database-backed outline, lesson navigation, private media, supporting resources, bookmark and completion tracking, auto-graded quizzes and written assignment submissions. The Sites design preview is separate.

| Check | Result |
| --- | --- |
| PostgreSQL 17.12 migration and fixtures | All four migrations applied to a fresh development database |
| PostgreSQL security suites | 24 groups and 162 assertions passed |
| Lint, TypeScript and Next.js build | Passed |
| Vitest | 12 passed |
| Playwright | 19 passed across preview and private-mode projects |

SQL verification used a native PostgreSQL instance with Supabase Auth and Storage metadata fixtures. Browser checks included fail-closed private routes and verified preview regressions. Authenticated editor use, signed Storage uploads and range playback still need provider acceptance on an isolated Supabase test stack. The editor supports Zoom attendee links and manually uploaded recordings. Automatic Zoom recording, external player integrations, student file submissions and instructor marking are separate work. No hosted migrations, production deployment or merge occurred.

## Phase 3 — Authentication and role-based access · 9 December 2026

**Status** Implemented on `development`, with application and PostgreSQL checks passed. Provider acceptance is pending.

- Added email-confirmed registration, login/logout, recovery, password reset and profile editing. Supabase sessions use HTTP-only cookies.
- Added current-session and MFA database gates. Administrators must use TOTP. Students may opt in. Lesson and resource routes check each requested UUID through the caller's RLS-scoped session.
- Added administrator enrolment approval, invitations and resend, account suspension and restore, instructor role and cohort assignments, and account activity. Successful payment and access approval remain distinct.
- Kept the Sites design preview separate. The server app defaults to private mode and blocks direct requests for preview-only learning files.

| Check | Result |
| --- | --- |
| Clean PostgreSQL 17.12 database | All three migrations applied, fixture seed remained guarded |
| Database security suites | 16 groups and 116 assertions passed on the native development database |
| Lint, TypeScript and production build | Passed |
| Vitest | 9 passed |
| Playwright | 18 passed across preview and private-mode projects |

The database verification used a Supabase-shaped Auth and Storage fixture rather than running the hosted services. No dedicated Academy development project was available in the connected Supabase account. Real Supabase registration and password recovery, invitation delivery through Resend, TOTP and authenticated Storage HTTP are awaiting an isolated test stack and configured provider credentials. The fixtures and unauthenticated browser tests do not stand in for that provider acceptance run. No hosted changes, deployment or merge occurred.

## Phase 2 — Premium UI and design system · 8 December 2026

**Status** Responsive design preview complete on the local `development` branch.

- Built learner, course room, instructor, administration, authentication, checkout, payment confirmation and account settings layouts.
- Applied an aubergine navigation rail, warm neutral reading surfaces, restrained plum accents, Newsreader headings, Manrope controls and the supplied Academy mark.
- Added searchable navigation, calendar downloads, lesson playback with a local sample and captions, worksheet downloads, assignment preview validation, instructor filtering, and separate payment and approval statuses.
- Documented tokens, component ownership, fixture assets and integration boundaries in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

| Check | Result |
| --- | --- |
| ESLint and TypeScript | Passed |
| Vitest | 1 passed |
| Next.js production build | Passed |
| Playwright desktop and mobile | 14 passed |
| Automated accessibility and reflow scan | 44 page and viewport combinations at widths of 320, 412, 768 and 1,440 CSS pixels. No automated violations or horizontal page overflow. |

The accessibility scan covered automated WCAG rules. Manual assistive-technology and full conformance verification remain pending. The app uses sample records and temporary browser state. Authentication, real payments, Zoom sessions, and secure submission storage require integration and credentials for the existing database and provider architecture. No data migration, merge, or production deployment occurred in this phase.

## Phase 1 — Database architecture · 8 December 2026

**Status** Migrations and access policies verified at the PostgreSQL layer on the local `development` branch.

- Added 46 RLS-protected LMS tables, four seeded role definitions and granular permission mappings.
- Enforced course and cohort consistency, idempotent billing events, immutable enrolment approval requirements and publication-aware access rules. The two private buckets restrict object reads by eligibility and keep writes behind trusted services.
- Generated TypeScript types from the migrated schema with Supabase PostgreSQL Meta. Added grouped entity diagrams, an access control matrix, guarded and repeatable synthetic fixtures, and the SQL security suite.

| Check | Result |
| --- | --- |
| New PostgreSQL 17.12 development database | Both migrations applied successfully |
| Development seed | Rejected without opt-in and loaded twice with opt-in |
| Database security suite | 8 groups passed, covering 76 assertions |
| Application lint, TypeScript, unit test and production build | Passed |
| Desktop and mobile Playwright smoke tests | 4 passed using local Chromium |

The workspace lacks Docker and Podman. SQL verification used a fresh native PostgreSQL database with a minimal Supabase-compatible Auth and Storage schema and role fixture. The suite exercised PostgreSQL grants, constraints, triggers and RLS against synthetic identities and Storage object metadata. Actual Auth, Data API and Storage HTTP requests still require a full test stack. No hosted database changes, merge, or deployment occurred. Phase 2 has not started.

No credentials are required by the app shell or the SQL verification. The full-stack check requires local Supabase services or an isolated Supabase test project with server-side credentials, a test administrator and configured Auth redirects. Use the commands in [TESTING.md](TESTING.md) to repeat the local check. The package includes a Git bundle with the complete development branch.

## Phase 1 — Initial scaffold · 8 December 2026

**Status** Complete locally on `development`.

### Completed

- Inspected the starting workspace, connected GitHub repository results and the live Academy Site. Created a separate LMS Git repository because no dedicated LMS checkout or connected repository was identified.
- Built the Next.js App Router shell with strict TypeScript, Tailwind and a liveness endpoint. Added a functional link to the current Academy website.
- Added a reproducible npm lockfile, a GitHub Actions verification workflow, Vitest and Playwright coverage, baseline response headers, an environment template and the required project documentation.
- Recorded the implementation plan for self-paced and cohort learning, payment verification and staff approval, private content, learner progress, Zoom recordings and certificates.

### Verification

| Check | Result |
| --- | --- |
| `npm ci` | Passed on Node.js 24.22.3 |
| `npm run lint` | Passed with zero lint warnings |
| `npm run typecheck` | Passed |
| `npm test` | 1 passed |
| `npm run build` | Passed |
| `npm run test:e2e` | 4 passed across Chromium desktop and mobile emulation against the production build |
| `npm audit --omit=dev` | npm reported zero production dependency advisories at verification time |

The Playwright browser download was unavailable in the workspace. The browser suite passed using an alternate local Chromium 158 executable. The GitHub workflow is configured and awaits its first remote run. ESLint 9 is pinned because the current Next.js lint configuration loads plugins whose peer ranges exclude ESLint 10. Review the pin when compatibility changes.

### Limitations and configuration

The initial scaffold required no credentials. Database migrations and RLS were added in the database architecture milestone above. Full provider workflows were outside the scaffold. The smoke tests do not establish full WCAG 2.2 AA conformance.

Phase 2 requires a local Supabase CLI environment or dedicated Supabase test project, an Auth redirect allowlist and a test administrator identity. See DEPLOYMENT.md for later provider prerequisites. A dedicated GitHub remote is required to run hosted CI and a separate Vercel project is required for deployment. No merge or deployment occurred in this phase.

### Continue from the packaged source

The separate Git bundle included with the source archive retains the development commit. From the extracted archive directory, use `git clone -b development ./savvysphere-academy-lms.bundle ./savvysphere-academy-lms-repo` to restore the branch and its history.

## Phase 8 — Assessments, assignments and resource library (11 December 2026)

Extended the curriculum editor, learner lesson, instructor queue and student library. PostgreSQL now enforces attempt limits, timing, assessment grading, assignment deadlines, resubmission, resource scope and certificate eligibility. The hosted app needs a matching development migration and a private malware scanner before file clearance can be verified. The implementation currently supports one learner file up to 3 MiB per submission. See [Phase 8 workflows and configuration](ASSESSMENTS.md).

Local verification covers the full migration and seed sequence, existing PostgreSQL regression suites and Phase 8 tests on PostgreSQL 17. The tests cover private answer keys, timed attempts, mixed marking, progress gating, cohort file scope, quarantine and resubmission. Lint, TypeScript, Vitest and the production build are part of the phase check. Hosted upload, scan and download verification remains pending.

## Phase 9 — Communications and certificates (11 December 2026)

Added programme announcements, learner inbox and preferences, Resend templates and delivery tracking, bounded retries, optional WhatsApp contact settings, and branded PDF certification with public verification. Certificate settings are Academy-wide and apply to new issues. Auth confirmation and recovery templates require installing in the Supabase project. The scheduler, DNS, SMTP, live Resend delivery and hosted certificate checks require isolated environment configuration. See [Phase 9 configuration and checks](COMMUNICATIONS.md).

Verification passed locally with 35 Vitest cases, 52 PostgreSQL checks, lint, TypeScript and the production build. The PDF test generated actual bytes using the packaged static font and verification destination. The local SQL harness reapplied the earlier migrations and guarded development seed before checking Phase 9.

## Phase 9 extension — Zoom live classrooms (11 December 2026)

Implemented cohort Zoom classroom controls, a time-limited attendee redirect, recording playback with cohort and lesson rules, and a durable import worker. Manual resumable uploads use the protected Bunny library with administrator publication. Isolated provider verification needs the Zoom OAuth app, cloud recording, verified webhook, worker and protected Bunny Stream connection. See [Zoom deployment and testing](ZOOM.md).

Verified locally with 38 Vitest cases, 55 PostgreSQL checks, lint, TypeScript and the Next.js production build. The database suite covers denial of raw attendee links, join eligibility, recording deduplication, leases, processing states, cohort publication and cancellation. Worker syntax was checked on Node 24. No hosted Zoom call, transfer or Bunny playback was performed.

## Phase 11 — Release audit (11 December 2026)

Added staging isolation and readiness checks, account and checkout rate limits, bounded Zoom and Resend webhook bodies, personal onboarding controls in the payment workspace, audited privacy requests, and a learner-owned summary export. Added a PostgreSQL verification job, database-backed browser scenarios and tablet coverage. Preserved Stripe sandbox-only processing and did not apply changes to production.

Local ESLint, TypeScript, 41 Vitest tests, the production build, 58 PostgreSQL checks and 30 Playwright tests passed. Local browser integration exercised both learning paths and staff actions with synthetic sessions. See [release evidence and known limitations](RELEASE_AUDIT.md), [staging configuration](STAGING.md) and the role guides in the README. The connected account has no separate LMS staging database. Hosted payment, Auth, delivery, streaming, storage, scan and Zoom service checks still require isolated credentials and acceptance testing.

## Premium learning experience redesign (11 December 2026)

Created an isolated redesign branch from the Phase 11 staging source. Reorganised learner resume, programme overview, classroom, calendar/live-class and academic activity navigation; improved resource filtering, staff grading, grouped administration and curriculum editor navigation. Preserved the existing security and integration contracts. See [Design review](DESIGN_REVIEW.md) for specific changes, evidence and limitations. The redesign preview falls back to explicitly labelled fixture screens only for its exact Vercel preview branch when an isolated project reference is absent. Hosted acceptance remains pending.

Verification passed with 42 Vitest tests, 58 PostgreSQL checks, 33 Playwright tests, 102 responsive route/width checks and the database-backed role walkthrough. Existing accessibility scan returned no automated violations over 44 route/viewport combinations. Before-and-after captures are linked from the design review.

## Editorial refinement (11 December 2026)

Following additional references from the owner (Unsection and HorizonX), refined the learning home and classroom visual hierarchy with a bespoke plum orbital illustration, editorial display type, progress measures, image-led course listing, and compact navigation. Existing learner and staff workflows, authentication and provider configuration are preserved. Added a regression assertion that the new decorative brand image is public while sample course files remain unavailable in live mode.

Verification: lint, TypeScript and production build passed, 42 Vitest cases and 33 Playwright cases passed, and 58 database checks passed. All 102 route/width inspections succeeded without horizontal overflow, 44 accessibility scans found zero automated violations, and the local database-backed role journeys passed. Hosted provider acceptance remains separate.

## Product-wide interaction and visual craft (11 December 2026)

Refined the overall UI/UX using the supplied references as a quality bar, not a template: original two-tone navigation glyphs, geometric course art, grouped navigation and breadcrumbs, a keyboard-operated command palette, reduced-motion-aware page/drawer/dialog/hover/press transitions, form focus, rounded controls and editorial sign-in. Corrected mobile navigation closing and search label accessibility while preserving existing role boundaries and workflow destinations.

Verification: lint, TypeScript, production build and 42 Vitest cases passed; 39 browser cases passed (including new command search, focus restoration, reduced motion and mobile payment-history navigation); 58 PostgreSQL checks passed, with the disposable database-backed student/instructor/admin journeys successful. 102 responsive inspections passed, 44 automated route/viewport accessibility scans and a command-palette scan found no violations. No hosted provider credentials or production permissions changed. The staging provider acceptance limitations remain unchanged. See [Design review](DESIGN_REVIEW.md) and [Design system](DESIGN_SYSTEM.md).
