# Database schema proposal

Phase 1 establishes the data model for review. The schema below will be introduced through versioned SQL migrations in later phases.

| Entity | Core relationships and invariants |
| --- | --- |
| profiles, user_roles | Reference Supabase Auth user IDs. Roles come from restricted writes. |
| courses, offerings | Unique course slug. Each offering belongs to a course and has a self-paced or instructor-led mode. |
| cohorts, cohort_instructors | A cohort belongs to an instructor-led offering. Instructor membership is unique per cohort and user. |
| modules, lessons | Ordered under a course. Publication state is independent of cohort release. |
| cohort_lesson_releases | Unique cohort and lesson. Reference compatible course lineage and store explicit UTC release time. |
| enrolments | User, offering and optional cohort. Cohort is mandatory for instructor-led access and absent for self-paced access. Enforce compatible offering and cohort and prevent duplicate active access for the same scope. |
| orders, payments, provider_events | Orders store opaque public references, offering, purchaser identity or verified claim data, currency and integer minor units. Provider session and event IDs are unique per provider. Payment state stays separate from access. |
| sessions, media_assets, learning_resources | Sessions reference cohorts. Media rows track provider asset IDs and availability. Resource records bind private storage object keys to an access scope. |
| progress, milestones | One progress record per enrolment and lesson. Scope milestones to an offering or cohort. |
| assessments, attempts, assignments, submissions, feedback | Reference course content and the applicable enrolment or cohort. Keep assessment answer keys restricted. Control attempt and submission uniqueness according to configured rules. |
| certificates | One certificate identifier per issuance and supported replacement policy. Record issue and revocation timestamps. Public verification scope requires product approval. |
| audit_events, outbox_jobs | Restrict reads and writes to required actors. Store minimal event data and stable keys for retries and idempotent external delivery. |

## Access policy design

Enable RLS on API-exposed tables before exposing them. Start from denial for anonymous users, then grant reviewed public catalogue reads if needed. Learners can read their own enrolments and eligible content and mutate only allowed progress or submissions. Instructors are scoped through cohort membership. Keep staff management and webhook writes behind explicit privileged server boundaries. Use database policy tests for learner A versus learner B, cohort membership, unpublished and future release content, role changes, revocation and object ownership.

Use UUID identifiers, foreign keys and indexed policy predicates. Keep webhook payloads to the minimum needed for audit and recovery. Plan deletion and anonymisation rules per data category before selecting foreign-key delete actions. Use synthetic local fixtures outside production workflows.
