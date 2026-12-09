# Course and curriculum management

Sign in to the server-backed LMS with an Administrator or Instructor account and open **Curriculum editor**. The static Sites preview remains a separate design preview. Configure authentication and provider credentials as described in [AUTHENTICATION.md](AUTHENTICATION.md), and apply migrations through the Phase 4 curriculum migration before starting the app.

## Configure a programme

1. Create a programme, give it a title and URL slug, and add a description. Upload a JPEG, PNG or WebP cover from **Programme details**.
2. Create courses inside the programme. Use **Order programme courses** to drag items into sequence or use the labelled move buttons. Select **Save order** to persist changes. Modules and lessons have their own equivalent controls.
3. Open a course and create a self-paced or instructor-led offering. Choose manual or automatic enrolment approval. Enter a price in currency units, such as `25.00` for GBP. Existing orders retain their original price reference. Set access duration in days or leave it blank. Duration is applied when an entitlement activates and does not alter existing active access when edited.
4. Add optional course prerequisites and assign instructors at programme or course level. Then add modules and lessons. Publish the relevant programme, course, offering, module and lesson. Change any level to **Draft / unpublished** or **Archived** to withdraw it. If a course belongs to multiple programmes, it stays available while at least one is published.
5. Payment integrations can write confirmed orders and verified payment records through trusted services. Automatic approval consumes those records only for offerings configured for automatic approval at enrolment time. In **Administration**, staff can send or resend the enrolment invitation. Checkout and the Stripe webhook remain separate integration work.

## Author and schedule learning

| What you want to do | Where to do it |
| --- | --- |
| Create text, video, recording, assessment or assignment lessons | Add the lesson to a module, choose its type and fill in its description, content and estimated duration. |
| Add a video or recorded class | Upload an MP4 or WebM to the lesson. The private player supports byte-range requests and saved playback positions. |
| Preview a lesson | Select **Preview lesson** in the editor. Only authorised staff can preview draft or unreleased content. |
| Attach a handout | Upload a PDF or Word document in **Downloadable resources** and set its publication status. |
| Create a graded quiz | Add an assessment and multiple-choice questions, select the correct option and set the pass mark and attempt limit. Questions cannot be changed after learners submit. |
| Assign written work | Create an assignment and publish it. Learners can submit one written response. Configure cohort deadlines in the cohort editor. |
| Set up a live class | Create an instructor-led cohort and class schedule item, select its live lesson, enter a Zoom attendee link and publish the item. |
| Add students or instructors | Use **Instructors and student allocation**. Sponsored allocation and purchase-linked approval use the Phase 3 invitation flows. |
| Share a cohort announcement | Create an announcement in the cohort editor. Set its publish time or leave it blank to publish when its status is set to Published. |

Class and deadline inputs explicitly use UTC. Relative release offsets use calendar days in the cohort's IANA time zone. Programme and course instructors can edit the content of their assigned courses. Class schedules, release rules, cohort roster visibility and announcements are restricted to the assigned cohort or administrators.

## Release and resume

| Rule | Learner access |
| --- | --- |
| Immediate | Available to learners with an active, approved entitlement. |
| Specific date | Available at the scheduled timestamp. |
| Relative to cohort start | Available after the configured number of local calendar days from cohort start. Negative offsets are supported. |
| Manual unlock | Available after authorised staff unlock the lesson. Staff can remove the unlock. |
| After prerequisites | Available when the learner has marked its required lessons complete on the same enrolment. Add at least one required lesson for this rule. |

All rules also check course and lesson prerequisites, publication, enrolment, entitlement and instructor-led cohort scope. Manual unlock can advance a timed release, while prerequisites still apply. Self-paced offerings use immediate release plus configured prerequisites. Course prerequisites use a learner's completed published lessons from an approved enrolment in the required course. Progress and playback positions are scoped to an enrolment. Intrinsically locked lessons can appear by title in the outline, and their contents, video and downloads remain protected.

## Integration boundary

Cover, video and document uploads use scoped signed Supabase Storage upload tickets. Store an object in the expected bucket and parent path before attaching it to the curriculum. Larger files are subject to the Supabase project's upload limit. Archive resource records to remove learner access. Replaced or interrupted objects may remain unreferenced in Storage, and can be reviewed and removed by an authorised operator.

Zoom attendance links and uploaded recordings are supported. Zoom API automation, external video providers, student file submissions and assignment marking are outside this phase. Verify authenticated browser uploads, range playback and actual email delivery against a dedicated Supabase test stack before live rollout.
