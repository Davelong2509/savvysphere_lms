# Deployment

## Current state

The LMS source is maintained on the [development branch](https://github.com/Davelong2509/savvysphere_lms/tree/development) of its dedicated GitHub repository. The Phase 2 Sites design preview has a separate project. The verification workflow creates test builds only. Connecting a Vercel project and selecting its production branch require release approval.

## Database migration gate

Run the development checks in [TESTING.md](TESTING.md) against an isolated Supabase stack before any hosted rollout. Verify Auth registration or invitation, the generated Data API permissions and actual private blob delivery. Confirm backups and the target PostgreSQL version. Keep local seed SQL out of hosted commands. The design preview and liveness route run without database credentials. The member workspace requires a configured Supabase project.

## Separate release topology

| Environment | Setup |
| --- | --- |
| Local | Node.js 24, `npm ci`, `npm run dev`. Phase 1 requires no credentials. |
| Test or preview | Dedicated Vercel preview environment, a test Supabase project, sandbox/test provider configuration and restricted access before exposing integration runs. |
| Production | Separate Vercel project settings and production-only provider keys and data. Connect the LMS domain after written release approval. |

Keep the existing Sites project and Academy marketing domain separate. A dedicated LMS subdomain is a proposed future choice. Check Git-triggered deployment settings before linking the repository or pushing branches. A check-only GitHub Actions workflow is included. Configure branch protection and required checks on the GitHub repository when connected.

## Authentication configuration

Use a server-capable Next.js environment for Phase 3. Set `LMS_PREVIEW_MODE=false` and follow the configuration and gated verification in [AUTHENTICATION.md](AUTHENTICATION.md). Keep the static Sites preview separate. Verify the provider email templates and storage access against the intended test project before connecting a live domain.

## Curriculum rollout

Apply the Phase 4 migration to the isolated environment. Verify provider upload limits and private cover, video and resource bucket behaviour with the same authenticated user and service roles used by the server. See [CURRICULUM.md](CURRICULUM.md).

## Provider setup by phase

| Provider | Required configuration before verification |
| --- | --- |
| Supabase | Dedicated test project or local CLI environment, publishable key, server secret for restricted admin flows, auth redirect allowlist and private Storage policies. |
| Stripe | Test account keys, test prices and currency policy, signing secret and configured webhook endpoint. |
| Resend | API key, verified sending domain and sender address. Verify Supabase Auth email delivery end to end. |
| WhatsApp | Academy support number in international format for optional `wa.me` link. No API credentials for this link. |
| Bunny Stream | Video library, API key, signed playback setup and app host restrictions. |
| Zoom | Academy-managed app, appropriate meeting and recording scopes, signing token and a host account eligible for cloud recording. |
| Vercel | Dedicated project, isolated environment variables, approved deployment settings and domain. |

Before an approved production release, validate secrets, auth redirects, webhook destinations, migrations, observability and backups against the target environment. Rehearse restoring an app artifact and document the safest recovery for each data migration. Use official provider documentation at implementation time.

## Dashboard rollout

Apply the dashboard migration after the curriculum migration. Smoke-test student enrolment switching, cohort assignment isolation, grading and published feedback, privileged reporting, certificate ownership, and CSV downloads. Verify the test admin session uses AAL2. Configure the optional support link in Platform Settings. See [DASHBOARDS.md](DASHBOARDS.md).

## Stripe sandbox rollout

Use an isolated Supabase environment and the sandbox key and signing secret documented in [PAYMENTS.md](PAYMENTS.md). Configure the webhook destination, verify it with Stripe test cards and confirm database role separation. Keep email delivery opt-in.

For guest checkout, disable public signups in the hosted Supabase Auth configuration. The server provisions paid learners through the Auth Admin API. Configure the Stripe signing secret and sandbox invitation settings described in [PAYMENTS.md](PAYMENTS.md) on the development Preview.

See [Phase 9 communications setup](COMMUNICATIONS.md) for the database migration sequence, Resend domain and webhook setup, Supabase Auth SMTP templates, scheduler and isolated preview checks.

The Zoom classroom integration adds a separate job worker. Apply the matching migrations and configure an isolated environment before previewing. See [Zoom deployment and testing](ZOOM.md).

## Phase 11 release environments

Follow the [staging and production checklist](STAGING.md) for isolation, provider acceptance, domain setup and recovery. The release decision and unresolved tests are recorded in [the security and readiness audit](RELEASE_AUDIT.md).
