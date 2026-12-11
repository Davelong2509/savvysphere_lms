# Architecture

## Phase 1 runtime

The Next.js App Router serves the LMS entry screen and `GET /api/health`. The app uses server-rendered React, Tailwind through PostCSS and local system fonts. The build has no runtime dependency on Supabase or other providers. GitHub Actions configuration runs local-equivalent checks with Chromium. The production target is a separate Vercel project. Sites continues hosting the Academy marketing site.

## Implemented PostgreSQL foundation

Two migrations create the LMS tables, indexes, private policy helpers, RLS grants and Storage policies on PostgreSQL 17. The local Supabase config exposes the public business schema and keeps `lms_private` outside the Data API. Profiles use the verified Auth subject. Granular permissions use protected database assignments, with Instructor scope derived from cohort membership.

The database joins the enrolment, current entitlement, offering publication and lesson release to authorise content. A payment event can be processed independently. Creating an entitlement early cannot bypass a pending manual approval. Strict course and cohort foreign keys carry scope into release schedules, enrolments, progress and assessed work.

See [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) for relationships, [ACCESS_CONTROL.md](ACCESS_CONTROL.md) for capabilities and [TESTING.md](TESTING.md) for database verification.

## Phase 2 UI architecture

The App Router uses a workspace layout for student, instructor and administration surfaces and a separate entry layout for authentication and transactional steps. Course content and layouts are server components where possible. Dialogs, calendar controls, account preferences and staff filters have narrow client boundaries. Design tokens and shared patterns are documented in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

Fixture reads are isolated in the preview feature. Simulated actions change only transient browser state. The development preview requires no provider credentials. Identity, payment, lesson access and upload enforcement must use the existing server and RLS boundaries when live integration begins.

## Phase 3 identity architecture

The session proxy refreshes Supabase cookies and keeps protected responses private. Server-side identity verifies the token then checks the current role, account, session and MFA status through PostgreSQL. Workspace routes and individual lesson and resource endpoints require this identity. Member content is fetched with the user-scoped client. The service client is confined to trusted identity, onboarding and administration operations. See [AUTHENTICATION.md](AUTHENTICATION.md).

## Phase 4 curriculum services

The staff editor uses authenticated RPCs with private PostgreSQL scope checks. Publication, cohort release and prerequisites are evaluated by the same database functions used by RLS and protected file routes. Ordered sibling writes and prerequisite graph updates use transactions. The learner path exposes locked titles without revealing content and stores progress per enrolment. See [CURRICULUM.md](CURRICULUM.md).

## Planned application boundaries

Start with a modular monolith. Keep route handlers and server actions thin and put business rules beside their owning feature. Introduce a database client, authorization layer and provider adapters when they have real callers. Prefer PostgreSQL constraints and transactions over coordination across services. Keep media transfer out of web requests.

| Boundary | Ownership and behaviour |
| --- | --- |
| Identity | Supabase Auth identifies users. Server access checks derive role and ownership from the verified identity. |
| Persistence | Supabase PostgreSQL stores business and lifecycle state. RLS scopes API access. Versioned migrations define data contracts. |
| Resources | Supabase Storage serves authorised private documents and submissions through short-lived signed URLs after entitlement checks. |
| Payments | Stripe Checkout handles payment. Signed webhook events update orders and queue or expose the approval work. Browser redirects show status from the app. |
| Transactional email | Resend sends invites and notices after a durable state change. Track retries and use stable delivery identities. Supabase Auth controls invite acceptance and identity. |
| Video | Bunny Stream handles processing and signed browser playback after server-side entitlement checks. Store asset IDs and processing state in the database. |
| Live classes | Zoom API provisions sessions and reports recording availability. Keep provider host credentials unavailable to learners. |
| Recording ingest | A verified Zoom event records an import job. Process it outside the webhook request, using supported transfer or trusted worker execution. Publish to the relevant cohort only after processing and staff release checks. |

## Access and lifecycle

A learner needs an active enrolment for the correct offering. Published self-paced lessons become eligible immediately. Instructor-led content needs both the matching cohort and a satisfied release rule. Apply this policy to lesson reads, playback tokens, resource downloads and submissions. Release times and assignment deadlines use `timestamptz`. The instructor sees cohort-local times and the learner can see their local equivalent.

Store verified payment and access decisions separately. Payment retries or duplicate events may update the same order and must not create duplicate enrolments. Use a transaction to approve an enrolment and record an invitation job. Provider webhook processing must consider delayed or out-of-order state changes. Use transaction-backed queues only when asynchronous work is introduced and select tools based on measured volume.

Start with separate test and live provider environments and one application/database stack per environment. Review provider regions, video retention and cost, Zoom cloud recording eligibility and Vercel execution limits before committing to a recording strategy.

## Dashboard queries

Dashboard pages render on the server through the caller’s Supabase session. Reporting procedures project scoped rows and aggregates. Isolated database operations for published grading, certificate issuance and revocation, and support settings record an audit event in the same transaction. See [DASHBOARDS.md](DASHBOARDS.md).

## Stripe sandbox checkout

A verified learner quotes a published path through a scoped database procedure. The server creates one Stripe Checkout Session per stored order and verifies its binding and amount. Signed events reconcile canonical Stripe data into one database transaction. Manual approval uses the existing invitation flow. Automatic approval inserts an email outbox entry for controlled sandbox delivery.

The checkout entry page presents the learner-facing order of operations and selected-path approval policy. Before enabling the Stripe handoff, its server component performs a read-only Stripe sandbox API request and a read-only privileged Supabase probe; it exposes only connection booleans and never returns credentials, payment data or provider account details. Presence of the webhook signing secret is shown separately from actual webhook acceptance. Payment access remains gated on successful signature verification and canonical event reconciliation.

## Phase 9 communication flow

Events from assessment results, enrolment, payment and completion create deduplicated notices or email jobs in the same database transaction. A scheduled service-role endpoint materialises upcoming reminders, leases queued emails and sends them through Resend. Signed delivery callbacks reconcile the final provider status. Auth confirmation and recovery remain inside Supabase Auth through its SMTP integration. Staff approval of a certificate snapshots its presentation and requirements outcome. An owner can download the resulting PDF, while public verification returns the minimum information for the opaque reference.

The Zoom classroom extension separates attendee access, provider operations and media transfer. The app verifies OAuth-scoped Zoom events and enqueues identifiers. A long-lived worker claims PostgreSQL leases, calls Zoom and uploads eligible cloud files to the protected Bunny library. Playback authorisation is tied to the current cohort and optional lesson release. The existing communications worker handles publication notices.

## Release environments

The named staging preview requires an explicitly selected Supabase project reference matching its configured origin. Application liveness and bearer-gated dependency readiness are separate. Hosted acceptance evidence is maintained per environment. See [Staging](STAGING.md).
