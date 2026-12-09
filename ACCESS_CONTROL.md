# Access control

Every LMS table uses row-level security. When a table is exposed to authenticated users, it requires a confirmed email, a current Supabase session and an unsuspended profile. Admin and opt-in MFA accounts also require AAL2. Grants in the migration define available operations and columns. A blank-authentication session has no LMS table grants. Signed-in Academy staff retain learner access only for their own eligible enrolments. The matrix describes each role's additional privileges.

| Data or action | Student | Instructor | Administrator | Super Administrator |
| --- | --- | --- | --- | --- |
| Profiles | Own read and edit of display name and time zone | Profiles of assigned cohort and self-paced learners | All profile reads | All profile reads |
| Role assignments | Read own roles | Read own roles | Read own roles | Read all roles, permissions and assignments |
| Programmes and catalogue | Read published programmes, courses, offerings and current prices | Read shared teaching material for assigned courses | Read catalogue and draft content | Same as Administrator |
| Lessons, assessments and resources | Read released, published content with qualifying access | Read teaching material for assigned courses, including drafts | Read across Academy | Same as Administrator |
| Cohort calendar, recordings and notices | Read released entries for active cohort and published general notices | Read assigned cohort delivery and notices | Read across Academy | Same as Administrator |
| Enrolments and entitlements | Read own | Read assigned cohort and self-paced enrolments | Read across Academy | Same as Administrator |
| Orders and payment summaries | Read own | Own purchase only | Read across Academy | Same as Administrator |
| Progress and submitted work | Read own, write own playback position for authorised lessons | Read assigned cohort and self-paced work | Read across Academy | Same as Administrator |
| Grades and feedback | Read own after publication | Review grades and publish assignment feedback for assigned learners | Review and grade across Academy | Same as Administrator |
| Certificates | Read own | Read assigned cohort records | Read across Academy | Same as Administrator |
| Inbox | Read and acknowledge own | Own only | Own inbox plus delivery logs | Own inbox plus delivery logs |
| Audit and platform settings | No access | No access | No access | Read audit and edit support address |
| Protected mutations | Own profile through scoped RLS | Own profile through scoped RLS | MFA-gated staff actions for eligible non-admin accounts | Same account actions plus trusted-operator role management outside the app |

Role-permission mappings are extensible through `roles`, `permissions`, `role_permissions` and `user_roles`. Initial Super Administrator assignment goes through an authorised operator using the trusted database connection after identity verification. No authenticated API role can grant roles or change permission mappings directly. Future server endpoints must authorise actor and target using current database state before any trusted write. Credentials stay in server-side configuration.

Instructor visibility follows the exact cohort assignment for instructor-led student records. Self-paced work requires a direct course or programme assignment. Shared course authoring material is visible to an instructor assigned to any cohort of that course. Provider identifiers for payment, media and Zoom, raw payment events, quiz answer keys and invitation digests lack authenticated read grants. Records with column-level grants require explicit projections when queried through the Data API.

Private buckets are `lms-learning-resources` and `lms-assignment-submissions`. Downloads require both a corresponding LMS record and a current authorisation decision. Submission files require the clearance flag. Direct client uploads, replacement, deletion and bucket visibility changes are restricted. Planned server-side upload handling must validate file content and scan for unsafe files before setting clearance. Use short-lived URLs if a later signed-download flow is introduced and account for URL validity after revocation.

References [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Storage access control](https://supabase.com/docs/guides/storage/security/access-control) · [Database types](https://supabase.com/docs/guides/api/rest/generating-types)


Phase 4 grants global course authoring and pricing to administrators. Instructors can author within assigned courses and manage schedules, releases, deadlines and announcements for assigned cohorts. The shared release policy guards learner reads, asset delivery and progress mutations. Assessment answer keys are returned only to authorised course staff through a scoped procedure. See [CURRICULUM.md](CURRICULUM.md).

Phase 5 report functions enforce domain permissions and current sessions. Only administrators can export aggregate revenue. Certificates can be issued and revoked by catalogue administrators. Learners can open an unrevoked certificate on their own enrolment. See [DASHBOARDS.md](DASHBOARDS.md).

## Phase 6 payment operations

Students see their own test orders and receipts. Instructors have billing access only to their own orders. Administrators require AAL2 for order review, eligible cohort reassignment, confirmation and aggregate reports. Super Administrators can configure the refund and dispute access policy. The webhook and email worker use server credentials.
