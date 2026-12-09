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
| Identity integration | Connect the app to Supabase Auth, implement session and invitation flows, establish staff provisioning, and verify through Auth and Data API requests before exposing live data. |
| 3. Catalogue and learning access | Course and cohort management, release rules, learner dashboard, private resources, progress and cross-cohort denial tests. |
| 4. Payments and enrolment | Stripe test checkout, verified event processing, refund handling rules, staff approval, email invitations and optional WhatsApp handoff. |
| 5. Video and live teaching | Signed Bunny playback, cohort Zoom schedules, recording ingest with retries and publication controls, captions and end-to-end provider tests. |
| 6. Assessment and completion | Assessments, upload validation, feedback, deadlines, milestones and certificate issue/revocation. |
| 7. Release readiness | Accessibility review, security and privacy checks, operational runbooks, recovery drill and owner-approved launch. |

Apply keyboard, screen-reader, mobile and WCAG 2.2 AA checks during feature work. Confirm international time zone display, clear access and payment status, and actionable error messages before launch.
