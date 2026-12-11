# Database schema

The four migrations in [supabase/migrations](supabase/migrations) create 51 LMS tables on PostgreSQL 17. The foundation migration creates constraints, indexes, role definitions and a deny-by-default RLS baseline. The access migration adds scoped grants, policies and private Storage buckets. The authentication migration adds suspension fields, a current-session RLS gate and trusted account/enrolment procedures. See [AUTHENTICATION.md](AUTHENTICATION.md). The curriculum migration adds prerequisite edges, programme and course instructor assignments, private media, release rules, access duration and learner progress operations. See [CURRICULUM.md](CURRICULUM.md). [Generated TypeScript types](src/lib/database.types.ts) mirror the public schema. Column visibility and row access still depend on the caller's grants and RLS.

## Identity and access

```mermaid
erDiagram
  direction TB
  AUTH_USERS ||--|| PROFILES : provisions
  PROFILES ||--o{ USER_ROLES : receives
  ROLES ||--o{ USER_ROLES : assigned_as
  ROLES ||--o{ ROLE_PERMISSIONS : contains
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : allows
```

Auth holds the login identity. On user creation, a trigger creates an empty profile and assigns Student. The permission registry resolves staff privileges from the database, and cohort assignment limits Instructor access. Staff can also enrol as learners. [Access control matrix](ACCESS_CONTROL.md)

## Curriculum and delivery

```mermaid
erDiagram
  direction TB
  PROGRAMMES ||--o{ PROGRAMME_COURSES : includes
  COURSES ||--o{ PROGRAMME_COURSES : appears_in
  COURSES ||--o{ OFFERINGS : delivers
  COURSES ||--o{ MODULES : contains
  MODULES ||--o{ LESSONS : groups
  OFFERINGS ||--o{ COURSE_PRICES : prices
  OFFERINGS ||--o{ COHORTS : schedules
  COHORTS ||--o{ COHORT_INSTRUCTORS : assigns
  COHORTS ||--o{ COHORT_LESSON_RELEASES : releases
  LESSONS ||--o{ COHORT_LESSON_RELEASES : scheduled_for
```

An offering is either self-paced or instructor-led. A cohort belongs to an instructor-led offering. Modules and lessons use unique positions within their parent. Composite foreign keys carry course and offering identifiers where needed to prevent cross-course associations. A cohort release row and its timestamp control access to cohort lessons.

```mermaid
erDiagram
  direction TB
  COHORTS ||--o{ COHORT_SCHEDULE_ITEMS : schedules
  COHORT_SCHEDULE_ITEMS ||--o| LIVE_CLASSES : hosts
  LIVE_CLASSES ||--o| LIVE_CLASS_CONNECTIONS : maps_to
  LIVE_CLASSES ||--o{ ZOOM_RECORDINGS : produces
  VIDEO_ASSETS o|--o| ZOOM_RECORDINGS : stores
  LESSONS ||--o{ LESSON_VIDEOS : contains
  VIDEO_ASSETS ||--o{ LESSON_VIDEOS : plays
  LESSONS ||--o{ LEARNING_RESOURCES : attaches
```

Schedule items also support milestones and workshops. Zoom connectivity is server-owned. Recording and video processing states are separate. Learning resources store document object keys. A lesson can reuse a video asset without duplicating provider records.

## Orders and access

```mermaid
erDiagram
  direction TB
  PROFILES ||--o{ ORDERS : places
  COURSE_PRICES ||--o{ ORDERS : prices
  ORDERS ||--o{ PAYMENTS : attempts
  PAYMENTS o|--o{ PAYMENT_EVENTS : reconciles
  PROFILES ||--o{ ENROLMENTS : joins
  OFFERINGS ||--o{ ENROLMENTS : receives
  COHORTS o|--o{ ENROLMENTS : groups
  ORDERS o|--o| ENROLMENTS : funds
  ENROLMENTS ||--o| ACCESS_ENTITLEMENTS : controls
  ENROLMENTS ||--o{ INVITATIONS : invites
```

Each order covers one offering and one currency. Currency uses three uppercase letters, and amounts are integer minor units bounded to JavaScript's safe integer range. The order total is a historical snapshot. A partial unique index allows one current price per offering and currency. Provider identifiers and event keys are idempotency anchors.

An enrolment snapshots the offering's approval policy at creation. Manual approval requires a distinct staff approver who holds `enrolment.manage`. Approved enrolments also need a currently active entitlement to reach published content. Withdrawal or expiry removes content access while preserving historical learning records. Invitation records store token digests and expiry. Checkout, event reconciliation, invitation acceptance, refund policy and scheduled delivery will use these tables in later phases.

## Learning records

```mermaid
erDiagram
  direction TB
  LESSONS ||--o{ ASSESSMENTS : assesses
  ASSESSMENTS ||--o{ QUIZ_QUESTIONS : asks
  QUIZ_QUESTIONS ||--o{ QUIZ_OPTIONS : offers
  QUIZ_OPTIONS ||--o| QUIZ_ANSWER_KEYS : correct_when
  ENROLMENTS ||--o{ QUIZ_ATTEMPTS : makes
  ASSESSMENTS ||--o{ QUIZ_ATTEMPTS : attempted_as
  QUIZ_ATTEMPTS ||--o{ QUIZ_RESPONSES : records
  QUIZ_OPTIONS ||--o{ QUIZ_RESPONSES : selected_as
```

```mermaid
erDiagram
  direction TB
  LESSONS ||--o{ STUDENT_PROGRESS : tracks
  ENROLMENTS ||--o{ STUDENT_PROGRESS : owns
  LESSONS ||--o{ ASSIGNMENTS : assigns
  ASSIGNMENTS ||--o{ COHORT_ASSIGNMENT_DEADLINES : due_by
  COHORTS ||--o{ COHORT_ASSIGNMENT_DEADLINES : sets
  ASSIGNMENTS ||--o{ ASSIGNMENT_SUBMISSIONS : receives
  ENROLMENTS ||--o{ ASSIGNMENT_SUBMISSIONS : submits
  ASSIGNMENT_SUBMISSIONS ||--o{ SUBMISSION_FILES : attaches
  ASSIGNMENT_SUBMISSIONS o|--o| GRADES : earns
  QUIZ_ATTEMPTS o|--o| GRADES : earns
  ENROLMENTS ||--o{ CERTIFICATES : earns
```

Each grade targets exactly one attempt or submission. Learners can read their own published grades and feedback. Correct options and their answer-key mapping are separate. Certificate rows preserve the issued recipient name and course title. A partial index restricts each enrolment to one unrevoked certificate. Completing a lesson and issuing a certificate are trusted writes.

## Operations

```mermaid
erDiagram
  direction TB
  PROFILES ||--o{ NOTIFICATIONS : receives
  NOTIFICATIONS o|--o{ EMAIL_DELIVERY_LOGS : sent_as
  PROFILES o|--o{ EMAIL_DELIVERY_LOGS : concerns
  PROFILES o|--o{ ANNOUNCEMENTS : authors
  COHORTS o|--o{ ANNOUNCEMENTS : receives
  PROFILES o|--o{ AUDIT_LOGS : acts
  PLATFORM_SETTINGS {
    text key PK
    jsonb value
    timestamptz updated_at
  }
```

Delivery logs store provider message IDs, attempt counters and status codes. Platform settings are for non-secret configuration. Audit records are append-only for the service role. Learner histories default to restricted deletion; agree retention and anonymisation rules before enabling live writes. Timestamps use `timestamptz`. Time zone names are validated for profiles and cohorts. Primary and unique keys cover stable identifiers, with additional indexes for enrolment scope, learner billing, schedules, content joins and inbox pagination.

## Phase 5 reporting

The Phase 5 migration adds no tables. It adds bounded reporting procedures and indexes for settled payments and submitted work. Rosters read progress, lessons and enrolments. Certificate changes reuse the existing partial uniqueness constraint, and grades reuse the per-submission uniqueness constraint. The public generated Typescript types include the new operations.

## Phase 6 checkout

The migration adds checkout_orders for policy and price snapshots, checkout_discounts for offering-level codes, and checkout_email_queue for leased delivery. All three tables have RLS. Provider events reuse payment_events, with failure codes and idempotent processing. Orders, payments, enrolments and entitlements remain separate.

## Phase 8 learning work

Assessments now store a deadline and time limit. Questions store their type, attempts store an expiry, written answers and objective points, and selected options stay in the existing relational response table. Assignments add a default deadline, rubric and per-assignment ZIP approval. Submissions retain revision requests and their deadlines. Resources carry category, description, audience and optional assignment association. The new RPCs reuse existing enrolment and instructor permission rules. See [Assessments, assignments and learning resources](ASSESSMENTS.md).

## Phase 9 communications and certification

Notifications have stable event keys and internal action paths. Notification preferences are private to the authenticated owner. Email logs point to private scheduled jobs with lease tokens and retry timing. Signed provider events reconcile with the accepted delivery reference. Announcements may target a programme or cohort. Certificates snapshot the completion date, template, signatory, optional signature and previous reference for replacements. Public verification accepts a single reference and returns only the verification fields.

Zoom classrooms now store instructor, description and join state on the schedule. Restricted attendee links and provider connections are separate from ordinary schedule reads. The private Zoom job queue tracks leases, polling, known Bunny asset IDs and retry state. Recording metadata stores a cohort through its classroom and may reference a compatible lesson.

## Release controls

`privacy_requests` records access and erasure requests linked to profiles, with one open request per user and kind. The private `auth_rate_windows` table keeps bounded, pseudonymous fixed-window counters. Only the server service role can consume or purge counters. Privacy state changes use a database RPC with actor and state checks and produce audit events.
