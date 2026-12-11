# Assessments, assignments and learning resources

## Instructor workflow

Open Curriculum and select a lesson. Create a draft assessment, add questions and publish when ready. Configure the pass mark, attempt limit, optional time limit and deadline. Use choice numbers for objective questions. Multiple-answer questions award full points only for an exact match. True or false uses 1 for True and 2 for False. Short answer, written responses and case studies go to the marking queue. Once the first attempt starts, create a new assessment to change its questions. All start and submission times use the database clock. Expired started attempts count toward the limit. The learner can see the expiry time, and answers are saved upon submission.

Create an assignment with instructions, marking criteria and an optional default deadline in UTC. A cohort deadline overrides the default. In Downloadable resources, upload the supporting document and then use Attach to assignment in its editor. The instructor review shows the response, rubric and attachment status. Publish the percentage and written feedback or request another submission with a new UTC deadline and instructions. Previous submissions remain in the review history.

## Files and library

Learners may submit a written response, an attachment, or both. The current maximum is one file of 3 MiB per submission. Supported types are PDF, DOCX, XLSX, CSV, SQL, PBIX, PNG, JPEG and WebP. Enable ZIP explicitly for an assignment. Legacy DOC and XLS are accepted as staff resources only. Staff resources use the existing Supabase signed upload flow and have a 25 MiB per-bucket ceiling, subject to the project's storage limits. Large Power BI submissions need a later direct upload flow. The library provides title search, category filtering and pagination. Instructors can manage lesson resources within their assigned curriculum. Administrators can widen visibility to eligible learners across the Academy, a programme or a cohort. The underlying lesson anchors the stored object. Programme eligibility uses checkout's programme mapping, with unambiguous course membership as a fallback for manually assigned enrolments.

Learner attachments use bounded server uploads, a private bucket and attachment-only downloads. Only the owner and authorised reviewers can access cleared files. File signatures and format markers reject common type mismatches. These are preliminary checks. A separate scanner must inspect the full file and its archive contents before opening access. SQL files are handled as inert attachments.

## Deployment checklist

1. Apply the Phase 8 migration to an isolated Supabase development database, then point the feature preview to that database. Deploy the application and migration together because the lesson, dashboard and library immediately use the new columns.
2. Verify storage credentials and test instructor and learner sessions with the development seed.
3. Configure a private HTTPS scanner endpoint in `SUBMISSION_SCAN_URL` and a server secret in `SUBMISSION_SCAN_TOKEN`. The LMS posts raw bytes with a bearer token and expects a successful JSON response with `{"verdict":"clean"}` or `{"verdict":"infected"}`. The scanner should reject encrypted or unsupported archives, enforce decompression limits and avoid retaining learner documents. Configure it in an approved environment for learner data.
4. Missing credentials, timeouts and unrecognised responses keep files quarantined. Once configured, assigned staff can rerun screening in review. Only a clean verdict releases the file.
5. Test real Supabase Storage upload, scanner verdicts and downloads in the isolated preview before release. The local PostgreSQL verification uses a Storage metadata fixture and does not test those network services.

## Completion rules

Learner calculations count published lessons and re-evaluate assessment requirements against stored grades. A lesson with a published assessment requires a published passing grade. A lesson with a published assignment requires the latest submitted work to have a published grade with no open resubmission request. Existing video resume and lesson completion flows are retained. Course certificates still require staff issuance and eligible course completion. The certificate insert also checks current entitlement and academic requirements. Programme percentage aggregates eligible completion across published programme lessons for the selected learning mode.

## Starter learning materials

`content/phase-8` contains editable teaching materials for ownership, business definitions, data quality, a practical case study and a read-only SQL Server exercise based on fictional data. Upload them through the curriculum editor and choose their categories and audiences. They have no public download URLs and are not automatically published.
