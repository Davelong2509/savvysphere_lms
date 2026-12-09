# Phase 5 dashboards

## Workspaces

| Route | Available workflows |
| --- | --- |
| `/student` | Switch between eligible or pending enrolments, resume released lessons, see progress and recent activity, join published cohort classes, track deadlines and results, download resources, read announcements, review enrolment and payment history, open certificates, and reach settings and support. |
| `/instructor` | Open assigned programmes, courses and cohorts, review enrolment progress, publish grades and feedback, download cleared submissions, and open curriculum tools for lessons, announcements, schedules and manual recording publication. A direct course or programme assignment enables self-paced review. |
| `/admin` | See Academy metrics and revenue, search and filter operational records, open curriculum and account tools, issue or revoke completion certificates, and export aggregate revenue. Super Administrators also have settings and the audit log. |
| `/admin/review` | Review work for a named cohort or the self-paced enrolments of a selected course. |
| `/student/certificates/[certificate]` | View and print a current certificate from your own enrolment. |

The live UI reads the configured database. The explicit design preview retains its independent sample records. Plus Jakarta Sans is the interface family. Newsreader remains the editorial and certificate display family. Dashboard icons use Lucide and carry accessible text equivalents through their controls and headings.

## Reporting and permissions

- Registered students counts student-role accounts without a staff role. Active enrolments counts approved, unsuspended accounts with a current active entitlement. Lesson access also checks publication, release and prerequisites. Pending enrolments includes paid records awaiting manual approval.
- Course performance reports the number of enrolments, approvals and current certificates. Learner progress uses published lessons as the denominator, including lessons awaiting release. Recent activity uses the latest recorded progress timestamps.
- Revenue counts successful internal payment records by their UTC settlement month and currency for the current month and previous 11 calendar months. Refunds and disputes in the recorded state fall outside the calculation. The chart and CSV are operational summaries. Bank reconciliation, taxes and payout accounting are provider work. CSV includes month, ISO currency, minor units and payment counts. Personal data stays in the protected workspaces.
- Student history panels show the latest records. Administration lists and instructor rosters and submissions use server-side pagination. Search treats wildcard characters literally. Ties use a stable record ID. Instructor grading rejects drafts, other instructors’ cohort records and the actor’s own work. Publishing a grade updates its submission and inserts an audit event in the same transaction.
- Certificate issuance requires an approved enrolment, an unsuspended learner with a name, a published course and completion of every published lesson. Certificates capture a snapshot of the learner and course names. The protected certificate page provides print styling. Public verification and automatic issuance are separate workflows.
- Settings edits currently cover the HTTPS Academy support address. With no value configured, the dashboard links to the Academy website. The audit list projects operational event names, entity types and timestamps. Privileged audit and settings checks are performed in PostgreSQL as well as the UI.

## Provider acceptance

Deploy the migration on an isolated Supabase project first. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `APP_URL` for member sessions. Existing administrator invite and account operations also need the server-only Supabase secret and transactional email configuration. Run the role and provider checks in [TESTING.md](TESTING.md).

The assessment workflow supports written submissions and download of already cleared attachments. Learner upload, file clearance automation and full Storage HTTP acceptance remain pending. Stripe sandbox order management and reporting are covered in [PAYMENTS.md](PAYMENTS.md). Automated Zoom imports, Bunny Stream playback, and hosted Auth and email acceptance require their respective test environments.

Official references [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Supabase database functions](https://supabase.com/docs/guides/database/functions) · [GitHub repository contents](https://docs.github.com/en/rest/repos/contents)
