# Staging and production release checklist

## Isolate the environments

| Environment | Git and web | Database and providers |
| --- | --- | --- |
| Development | Local checkout, demo UI only when explicitly enabled | Local Supabase with synthetic seed. Provider calls opt-in |
| Staging | `phase-11-staging`, Vercel Preview, canonical HTTPS hostname | Dedicated Supabase project, isolated Bunny library, Stripe sandbox, Zoom test host, email capture first |
| Production | Academy-approved release and custom domain | Separate credentials, real data, protected video library, approved retention and backups. Live Stripe stays disabled in this code |

Set the Next.js project Root Directory to the LMS repository root containing `package.json`. Scope environment variables to the staging branch in the Vercel Preview environment. Set `LMS_PREVIEW_MODE=false`, `LMS_DEPLOYMENT_TIER=staging`, the new `LMS_STAGING_SUPABASE_REF`, the matching Supabase URL and publishable and server keys, and the canonical `APP_URL`. Provide long, distinct random values for the rate limit and readiness secrets. Configure the Auth Site URL, redirect allowlist, branded templates and MFA in the same Supabase project. Install [the Auth templates and redirects](AUTHENTICATION.md) and use synthetic learners and staff. The reserve project ref is operator configuration and must be compared with the existing LMS project ref during review. Keep all secrets server-side and never paste them into public commit or issue content.

Run the database checks locally first. For hosted staging, verify the target ref in the CLI and use `supabase db push --dry-run` before `supabase db push`. Inspect migration history and run the bearer-authenticated `GET /api/internal/readiness` from the exact deployed URL. Require HTTP 200 and `tier=staging`. Use `/api/health` for liveness only. Scope webhooks to the staging hostname and confirm that provider deliveries reach the application behind any Vercel Deployment Protection. Preserve private workspace access controls and use a provider-supported webhook ingress configuration. Leave the production domain and Git branch untouched. In a separately approved production release, verify DNS and TLS, then update allowed origins and provider callback URLs to the approved hostname.

## Provider configuration and hosted acceptance

| Area | Configuration and acceptance evidence |
| --- | --- |
| Stripe | [Sandbox and webhook](PAYMENTS.md). Set the staging database allowlist and use the staging endpoint signing secret. For each path verify price, success, cancel, decline, refund and duplicate/delayed event handling. A redirect alone must leave access unchanged. Record the sandbox event ID, LMS state and access outcome. |
| Enrolment and Auth | [Invitation setup](AUTHENTICATION.md). For each path use a synthetic email, verify paid order, approve as staff, generate the onboarding link and send it personally if the Academy uses manual delivery. Verify password creation, link reuse and expiry, existing-account attachment, student login and denial after suspension. Invite and recovery links must return to the staging hostname. |
| Bunny and Storage | [Protected streaming](VIDEO.md) and [private coursework](ASSESSMENTS.md). Verify eligible playback, resume and mobile controls, denial of expired grants and wrong cohorts, no public media or storage URL, scanner fail-closed, quarantine, and allowed downloads. |
| Zoom and worker | [Zoom OAuth, scopes, webhook, and worker](ZOOM.md). Verify assigned instructor scheduling and cancellation, eligible local-time cohort join, one authorised cloud recording through durable import, retry and manual publication. Test the resumable manual upload if cloud recording is unavailable. Monitor queue age and avoid running two schedulers for the same staging URL. |
| Email and jobs | [Communications setup](COMMUNICATIONS.md). Start in capture mode. For controlled provider tests configure a verified sender domain and DNS, protected jobs and webhook secrets, an exact recipient allowlist and a dedicated SMTP or Resend identity. Verify delivery and a controlled bounce, delivery deduplication, and certificate notification. |
| Staff and assessment | Use an isolated instructor plus admin and super admin with MFA. Verify programme/cohort restrictions, assessment grading and attempt limits, assignment review and resubmission, certificate eligibility, PDF and public verification, revocation, export restrictions and audit coverage. |
| UI and performance | Run smoke checks on desktop, tablet and physical iOS/Android. Review keyboard/focus, screen readers, caption and checkout accessibility, error and loading states, timings for real lists, uploads and playback, and narrow viewport navigation. |

Keep hosted evidence in a protected release record. Include commit, environment, dates, role, evidence references and pass/fail outcomes. Omit emails, tokens, filenames tied to individuals and session IDs from shared reports. Require an independent reviewer for material access-control, payment and migration changes.

## Operating and recovery procedures

- Before any release, take a tested database backup and record migration versions. Back up private Storage objects and protected video sources through separate provider-approved processes. A database restore alone does not restore stored files. Keep backups encrypted and restrict access to named operators.
- Rehearse restoration into an isolated project. Compare migration markers, row and object counts, permissions, sample certified exports and eligible media playback. Disable delivery, payment event intake and worker dispatch during restoration, then reconcile events before re-enabling them. Roll back the app to the last known-good preview only where schema compatibility is verified. Prefer a reviewed forward migration to destructive rollback.
- Alert on liveness/readiness, elevated auth/checkout errors, provider signature failures, payment reconciliation mismatches, quarantined uploads, pending mail/recordings, certificate failures and backup/restore age. Correlate with internal operation IDs and provider event IDs. Redact credentials, recovery links, contact details, raw payment payloads and student submissions.
- Release owners must approve the error-monitoring destination, on-call ownership, incident notification process, recovery point and time objectives, backup schedule and retention, service plans and processor regions before go-live. Rehearse restore and secret rotation, review staff permissions and apply lockfile updates regularly.

Provider references [Vercel environments](https://vercel.com/docs/deployments/environments) · [Vercel Deployment Protection](https://vercel.com/docs/deployment-protection) · [Supabase backups](https://supabase.com/docs/guides/platform/backups)
