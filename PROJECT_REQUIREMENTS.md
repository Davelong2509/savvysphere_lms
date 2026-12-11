# Project requirements

SavvySphere Academy is a UK-based professional training provider serving career changers and working professionals worldwide. Programmes cover data governance, data quality, data management, SQL Server, Power BI and professional development.

## Learning experiences

| Capability | Self-paced | Instructor-led |
| --- | --- | --- |
| Enrolment | Approved learner can access published, eligible lessons immediately | Approved learner is assigned to a specific cohort and sees content released for it |
| Delivery | Recorded lessons and course materials | Scheduled Zoom classes, released lessons and recordings from completed sessions |
| Practical work | Assessments and assignment submissions | Assessments, cohort deadlines, submissions, feedback and milestones |
| Continuity | Save lesson progress and resume learning | Retain access to released lessons and recordings while enrolment remains active |
| Completion | Issue a certificate after configured course requirements are met | Apply the cohort offering’s configured completion rules |
| Bonus resources | Authorised learners can download PDF and Word templates | Same resource rules, with cohort eligibility where applicable |

Video should stream through access-controlled playback. The learner interface exposes download actions for eligible documents and templates. Playback protections do not guarantee prevention of capture.

## Enrolment journey

The planned flow is Stripe Checkout, verified payment, an order confirmation with a reference, staff approval, then a secure LMS email invitation or access notice. The confirmation can offer a WhatsApp link with a prefilled order reference so the learner can reach staff. Payment and approval remain durable LMS records. WhatsApp is optional support. Sending the WhatsApp message is the learner’s action, and a redirect or order reference never grants access.

Confirm staff approval turnaround, refund and dispute rules, entitlement duration, certificate criteria, and whether every offering uses manual approval before implementing the flow.

## Roles

- Learner accesses eligible content and their own progress, submissions and feedback.
- Instructor manages assigned cohorts, schedules and feedback within their remit.
- Academy administrator manages catalogue, cohorts, orders, enrolments, invitations and audit history.

## Delivery phases

| Phase | Deliverable and exit criteria |
| --- | --- |
| 1. Foundation and database | Separate repository, runnable Next.js app, schema and types, scoped RLS, private Storage policies, local migration verification and development commit. |
| 2. Premium UI and design system | Responsive role-specific and transactional layouts, reusable interface components and isolated development fixtures. |
| 3. Authentication and role-based access | Supabase identity and session integration, email verification, invitations, password flows, MFA, staff provisioning and scoped API authorization. |
| 4. Curriculum and cohorts | Database-backed programme and course authoring, ordering, pricing, schedules, server-side release rules, prerequisites and learner progress. |
| Payments and enrolment integration | Stripe test checkout, webhook-driven payment verification, refunds, approval and email. |
| 5. Video and live teaching | Signed Bunny playback, cohort Zoom schedules, recording ingest with retries and publication controls, captions and end-to-end provider tests. |
| 6. Assessment and completion | Assessments, upload validation, feedback, deadlines, milestones and certificate issue/revocation. |
| 7. Release readiness | Accessibility review, security and privacy checks, operational runbooks, recovery drill and owner-approved launch. |

Apply keyboard, screen-reader, mobile and WCAG 2.2 AA checks during feature work. Confirm international time zone display, clear access and payment status, and actionable error messages before launch.

## Phase 5 acceptance

The student, instructor and administrator dashboards use real LMS records. Acceptance covers multiple learning environments, staff scope, server-side reporting and grade publication, certificate privacy, aggregate export protections and responsive reflow. Feature boundaries and provider acceptance are tracked in [DASHBOARDS.md](DASHBOARDS.md).

## Phase 6 acceptance

One-time payments use isolated Stripe sandbox Checkout. GBP is the default. Verified payments drive manual or automatic approval. Refund and dispute events drive access review. Test reports exclude personal data. Production processing and instalment activation require separate approvals.

## Release acceptance

Promotion requires an isolated staging environment and recorded provider, role, accessibility, recovery and privacy checks. See [the release checklist](STAGING.md) and [the audit](RELEASE_AUDIT.md). Live payment enablement and production deployment require separate Academy approvals.
