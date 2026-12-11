# Testing

## Phase 1 commands

| Command | Coverage |
| --- | --- |
| `npm run lint` | ESLint with Next.js, TypeScript and Core Web Vitals rules. |
| `npm run typecheck` | Next.js route type generation and strict TypeScript. |
| `npm test` | Vitest unit check for the minimal uncached liveness response. |
| `npm run build` | Next.js production build. |
| `npm run test:e2e` | Playwright desktop and mobile Chromium smoke tests against the production build. |

Run `npm ci`, `npm run verify`, `npx playwright install chromium`, then `npm run test:e2e` locally. Keep port 3100 free for Playwright. GitHub Actions installs Chromium and its Linux dependencies. The smoke checks cover keyboard focus, overflow, the marketing link destination and baseline response headers. A full WCAG 2.2 AA audit is part of later release verification.

## Future integration verification

| Area | Priority cases |
| --- | --- |
| Identity and RLS | Anonymous, learner, instructor and admin roles, session expiry, direct database access rules, cross-cohort isolation, restricted mutations. |
| Course delivery | Self-paced access on approval, cohort release boundary cases, previous lessons and recordings, revoked access, signed-resource expiry. |
| Payments and email | Checkout success and failure, signed events, duplicate and out-of-order delivery, refund/dispute state, invite expiry and email retry. |
| Video and Zoom | Real test session, signed playback, Zoom recording availability, import retry and duplicate prevention, private assets and caption delivery. |
| Assessments | Deadline and timezone boundaries, failed or duplicate uploads, feedback visibility and certificate eligibility. |
| Accessibility and performance | Keyboard and screen reader flows, contrast, zoom and reflow, representative mobile network speeds. |

Use synthetic fixtures and isolated provider accounts. Record which provider paths used actual test credentials in DEVELOPMENT_PROGRESS.md.

## Tooling references

[Next.js App Router](https://nextjs.org/docs/app/getting-started/installation) · [Tailwind CSS with Next.js](https://tailwindcss.com/docs/installation/framework-guides/nextjs) · [Vitest](https://vitest.dev/guide/) · [Playwright web server](https://playwright.dev/docs/test-webserver) · [GitHub Actions for Node.js](https://docs.github.com/en/actions/tutorials/build-and-test-code/nodejs)

## Phase 1 database joins and policy tests

Use the Supabase CLI 3.5.0, Docker or Podman, and `psql`. These commands reset the dedicated local development database. The seed includes synthetic accounts with no login credentials.

```bash
supabase start
supabase db reset --no-seed
PGPASSWORD=postgres psql \
  --host=127.0.0.1 --port=54322 --username=postgres --dbname=postgres \
  --set=ON_ERROR_STOP=1 \
  --command="SET lms.enable_development_seed = 'on'" \
  --file=supabase/seed.sql
supabase test db
supabase gen types --schema public > src/lib/database.types.ts
```

The roll-back-only security suite tests positive and negative paths under `anon`, `authenticated` and the trusted service role. It covers both learning modes, target learner and cohort, release and expiry, authorised approval, access revocation, protected quiz and provider data, private object policy composition, billing independence, profile edits, draft feedback and role escalation resistance. Storage tests write metadata rows inside the test transaction. Exercise real uploads and downloads over HTTP separately when the Storage and Auth services are available.


## Phase 2 browser regression coverage

The desktop and mobile Playwright projects exercise all application surfaces. They cover keyboard entry and mobile navigation, lesson playback metadata, resource downloads, assignment file validation and confirmation, account preferences, schedule, search, staff filtering and preview approvals, and the checkout/confirmation boundary. The responsive checks verify each required surface stays within the viewport. The browser suite uses synthetic content and does not call external service APIs.


## Phase 3 authentication coverage

The Playwright suite starts isolated preview and fail-closed app instances. The live-boundary project exercises protected page redirects, denied lesson and download APIs, fabricated cookies, and direct requests for sample assets. Vitest checks continuation allowlisting, credentials, role resolution, denied user contexts, out-of-scope resource lookups and download response headers.

The SQL suites exercise the actual migrations using synthetic Auth/Storage records, including verified registrations without access, current-session and factor checks, instructor scoping, account revocation and restore, payment-backed approval, invitation expiry and replay protection, and blocked client staff operations.

Use [AUTHENTICATION.md](AUTHENTICATION.md) to run the explicit provider acceptance checks against isolated Supabase and test mail accounts. The unauthenticated browser checks and SQL fixtures do not validate live Auth, actual email receipt or Storage HTTP behaviour.


## Phase 4 curriculum coverage

The curriculum SQL suite covers administrator and instructor scoping, ordering, pricing, all release modes, lesson and course prerequisites, asset path ownership, quiz scoring, assignment deadlines, cohort privacy, and automatic versus manual access approval. File-format, byte-range and price conversion tests run in Vitest. Playwright also checks anonymous access to the curriculum editor and media endpoint.

Use a complete isolated Supabase stack to test signed upload, authenticated editor use and byte-range media delivery through the browser. See [CURRICULUM.md](CURRICULUM.md).

## Phase 5 dashboards

Run `npm run verify`, `npm run test:e2e` and `supabase test db` against the isolated development database. The dashboard database suite tests administrator assurance, an instructor’s own and other cohorts, explicit self-paced assignments, learner privacy, successful payment aggregation, grading, certificate issuance and revocation, settings, audit records and suspension. The production Next.js build has also been exercised in Chromium against local PostgREST and PostgreSQL using development-only signed sessions. Repeat registration, recovery, MFA enrolment, email and Storage operations against a full isolated Supabase stack before release.

## Phase 6 payment verification

The checkout SQL suite covers quote and channel authorisation, duplicate attempts and events, verified delayed settlement, cancellations and declines, refund and dispute policy, existing learner access, queue leasing and administration. Vitest verifies Stripe’s signature parser with synthetic signed payloads, live-mode rejection and checkout policy. Run the provider sandbox acceptance matrix in [PAYMENTS.md](PAYMENTS.md) when a sandbox is configured.

Run `guest_checkout.test.sql` with the isolated development fixtures to verify browser-bound order status, duplicate prevention, account provisioning after verified payment, the manual invitation gate and entitlement scope. In the hosted sandbox, open checkout in a private window and complete the £1 and £2 paths with controlled test addresses. Confirm the tutor-led invitation only arrives after approval.

Phase 8 database regression cases are in `supabase/tests/phase_eight.test.sql`. Run with the development seed and existing database regression suites. To verify the hosted preview in an isolated environment, publish a mixed quiz and assignment, sign in separately as the learner and assigned reviewer, submit before and after deadlines and verify quarantine and clean file download. Check the same resource from another cohort. The PostgreSQL tests exercise authorisation and state transitions, while the hosted check exercises Supabase Storage and the scanner.

Phase 9 coverage lives in `supabase/tests/phase_nine.test.sql` and `tests/unit/communications.test.ts`. The SQL suite checks ownership, programme scope, outbox leases and retries, and certificate requirements, replacement and public verification. The unit suite checks safe rendering, provider authentication, click-to-chat links and actual PDF generation.

Zoom coverage is in `supabase/tests/zoom_classrooms.test.sql` and `tests/unit/zoom.test.ts`. The database suite tests join boundaries, deduplication, leases and publication. Run `node --check scripts/zoom-worker.mjs` before deployment. The isolated provider acceptance sequence is documented in [Zoom deployment and testing](ZOOM.md).

## Release verification

Run `npm run verify` and `npx playwright install chromium && npm run test:e2e`. Run `npm run qa:db` with `LMS_QA_DB_URL` pointing at an empty, disposable PostgreSQL 17 database called `lms_verify` on 127.0.0.1. The adapter supplies minimal Supabase Auth and Storage schemas and runs every migration and SQL suite. It cannot establish hosted Supabase Auth, Storage or provider behaviour. Run `npm run build` before `npm run qa:browser`. Set `LMS_QA_POSTGREST_BINARY` to an installed PostgREST 13 executable and use the disposable database. Reset that database between browser runs that mutate the same fixtures. [Hosted acceptance](STAGING.md) requires separate provider credentials and evidence.
