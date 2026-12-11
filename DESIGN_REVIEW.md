# Premium learning experience — design review

Branch: `premium-learning-experience`, based on the Phase 11 staging source. The Academy logo, marketing website, database records, server-side entitlement checks and provider integrations are preserved. No database migration is required for this redesign.

## Original experience

- The student home treated progress, account history and upcoming work as equally weighted panels. Large display headings and promotional artwork consumed valuable learning space.
- The course room reused the general navigation shell, leaving the video smaller and introducing competing navigation.
- Course listings led directly into individual lessons and exposed little of the overall curriculum.
- The calendar and live classroom shared one schedule view. There was no dedicated assignment or assessment destination.
- Staff roles shared the student rail. Administrative records were reached through an overfilled set of dashboard tabs, while grading sat deep in a long page.
- Resources were largely a title-and-download list. Programme context and filtering were limited.

## Reference research

The review used public product guides, documented learner experiences and publicly visible screenshots or demonstrations, with no access to private competitor accounts. The design is original and uses the following patterns.

| Reference | Pattern applied |
| --- | --- |
| [LearnWorlds learner experience](https://support.learnworlds.com/support/solutions/articles/12000091813) | Keep learning content and lesson navigation in a dedicated player. |
| [Thinkific student experience](https://support.thinkific.com/hc/en-us/articles/360030353834-The-Thinkific-Student-Experience) and [student preview](https://support.thinkific.com/hc/en-us/articles/360030737873-Previewing-Your-Course-as-a-Student) | Distinguish learning paths and separate course authoring from learner preview. |
| [Coursera learner help](https://www.coursera.support/s/learner-help-center?language=en_US), [learner guide](https://www.mass.gov/doc/dcs-info-14-569b-coursera-learner-guide/download#page=35) | Prioritise resume, current learning work, grades and deadlines. |
| [Udemy mobile player](https://support.udemy.com/hc/en-us/sections/4411124140951-Mobile-course-player) | Provide lesson navigation and supporting materials alongside playback. |
| [MasterClass lesson experience](https://www.masterclass.com/classes/deadmau5-teaches-electronic-music-production/chapters/on-stage-the-show) | Treat watching as the main experience, with accompanying practice materials. |
| [Canvas calendar](https://community.instructure.com/en/kb/articles/661792-how-do-i-view-the-calendar-of-events-and-assignments-for-a-student-in-the-canvas-parent-app-on-my-android-device) and [SpeedGrader](https://community.instructure.com/en/instructure/kb/articles/662775-what-is-speedgrader) | Calendar agenda and a focused submission-review workspace. |
| [Moodle course index](https://docs.moodle.org/502/en/New_for_teachers) | Expandable modules with visible completion and availability. |
| [360Learning assessment statistics](https://support.360learning.com/hc/en-us/articles/38722615651348-View-statistics-for-legacy-programs) | Surface instructor work and learner progress in context. |
| [Linear filters](https://linear.app/docs/filters) | Compact groups, clear active selection, URL-addressable filtered views. |
| [Stripe dashboard search](https://docs.stripe.com/dashboard/search) | Keep payment references, operational states and actions in structured tables. |
| [Notion database views](https://www.notion.com/help/views-filters-and-sorts) | A resource library with deliberate filters and restrained document rows. |

## Delivered experience

- **Workspace system.** Light neutral navigation, role-specific academic and operational groups, accessible collapse and mobile drawer, active query views, existing notification menu and account actions. Page headings now use the existing Plus Jakarta Sans font at a more compact scale; the approved plum accent and existing image asset remain. Newsreader is retained for selected editorial elements and certificates. Buttons, tables, status badges, form fields and reduced-motion transitions share the existing token system.
- **Learner home.** The next available incomplete or recently watched lesson drives a resume panel with actual title, module, duration where recorded, progress, and programme view. Cohort learners have a class/deadline agenda. Self-paced learners do not see the cohort agenda. Account history and support are secondary. Enrolment selection remains scoped to the signed-in student.
- **My learning.** Real approved artwork, with restrained category-specific artwork when no cover exists; curriculum progress and counts, cohort context, actual description, expandable module overview and accessible locked lesson labels. Missing duration is omitted.
- **Classroom.** Independent compact header, full-width video within the reading area, current module and lesson metadata, curriculum rail on wide screens, mobile disclosure, toggleable focus mode, lesson completion, navigation and existing video controls. Text and practical lessons use existing content, assessment and resource sections.
- **Live classes and calendar.** Dedicated cohort session and recording list, scheduled/starting/live/completed/cancelled states, authorised join action, local-time display, calendar month/week/upcoming views and released assignment/assessment deadlines. No raw Zoom join URL is placed in the page.
- **Academic activity and library.** Separate assignment, assessment, certificate and announcement destinations. Available work uses current enrolment and the authorised learning path. Resource title, category, programme-specific scope and file-extension filters, publication-update metadata and guarded download links. Assessment questions use numbered fieldsets and accessible selectors; assignment uploads retain the existing quarantine and validation controls.
- **Instructor.** Focused roster, grading and marking views, scoped cohort/course selector, submission-status filter and direct existing marks, feedback, resubmission and download actions.
- **Administration and authoring.** Grouped administration rail, actual enrolment approval queue above revenue, more compact records, separate payment and access states, dedicated curriculum navigation and publication indicators. Existing lesson authoring, reorder, staff preview, video uploads, and pricing forms remain wired to their authorised actions.
- **Checkout and account.** More compact hierarchy, consistent controls, clear order summary and sandbox status. Existing Stripe verification, manual approval, optional WhatsApp and personal onboarding workflows remain unchanged.

## Visual evidence

The comparisons in [design evidence](docs/design-evidence/) were captured using Chromium with the original and new builds, at the same viewport dimensions. All data in these screenshots is development-only, either the existing labelled preview content or disposable PostgreSQL fixtures.

## Remaining limitations

- Hosted acceptance for actual Auth, Stripe, Zoom, Bunny, Storage/scanner and email delivery still depends on the separate staging project and provider configuration described in the Phase 11 audit. The redesign does not resolve those prerequisites.
- The visual preview uses existing explicitly labelled fixtures. It cannot create real accounts, payments or learning records. The live-mode tests use real Next.js/PostgREST/PostgreSQL with synthetic sessions and do not exercise the real hosted providers.
- Exact locked lesson dates and unmet prerequisite names are not included in the current learner-path response. A generic release/prerequisite explanation is shown without exposing restricted lessons.
- Learning objectives, instructor biographies, reliable file sizes, transcript/note-taking, inline document preview and general-purpose bulk operations require additional content/metadata or reviewed backend capability. No inactive controls were added for them. Resources filter programme-specific scope only, while unfiltered results retain global, course and cohort resources. A file type is derived from the stored extension where available.
- Automatic user-land calendar exports and real browser playback are still provider acceptance items. The preview sample calendar retains its existing ICS links.
- The accessibility target is WCAG 2.2 AA. Automated tests are evidence of selected checks, with keyboard/assistive-technology and physical device acceptance outstanding.

## Deployment

The named Vercel preview branch uses an isolated project reference for real staging. Until `LMS_STAGING_SUPABASE_REF` is configured it serves the existing clearly labelled read-only design preview; the staging Auth guard prevents connection to the current database. This fallback applies only to the exact redesign preview branch. For an actual staged deployment, configure the separate project and matching environment variables, set `LMS_PREVIEW_MODE=false`, and verify readiness as described in [STAGING.md](STAGING.md). Production merging and live payment activation require approval.

## Verification record — 11 December 2026

| Check | Result |
| --- | --- |
| ESLint, TypeScript, build | Passed |
| Vitest | 42 passed |
| Database migration/seed regression | 58 PostgreSQL checks passed |
| Playwright | 33 tests passed across desktop, tablet and mobile projects, including the new programme overview, focus toggle and resource filtering |
| Visual layout inspection | 66 baseline route/width checks and 102 redesign checks across 360, 390, 768, 1024, 1280 and 1440 pixels. All returned successful responses and no page-width overflow |
| Automated accessibility | 44 existing route/viewport scans with axe found zero violations; manual conformance review and new authenticated views require further coverage |
| Database-backed browser acceptance | Passed cohort and independent learning, activities, programme overview, weekly/agenda calendar, assessment grading, assignment submission and instructor grading, manual approval/invitation generation, certificate issuance/revocation, privacy and role boundaries |

The visual QA harness exercised actual rendered pages with only disposable test records. No external charges, real email deliveries, meetings, or student-data changes were made.

- [Student home comparison](docs/design-evidence/student-home.webp)
- [Classroom comparison](docs/design-evidence/classroom.webp)
- [Staff and checkout comparisons](docs/design-evidence/staff-and-checkout.webp)
- [Database-backed screens](docs/design-evidence/data-backed.webp)

## Editorial visual refinement — additional references

Reviewed the rendered public galleries at [Unsection](https://www.unsection.com/) and [HorizonX](https://horizonx.so/). The former uses strong section-level hierarchy, editorial typography and clean image grids. The latter gives striking artwork visual priority and leaves surrounding controls minimal. The Academy applies these general principles in an original treatment: an immersive full-bleed plum resume panel with bespoke generated orbital artwork, more distinct progress and lesson action hierarchy, an image-led course shelf, quieter workspace chrome, and refined classroom typography. The interface retains the Academy's own identity, content and authorised interactions.

The new illustrative image is a compressed local WebP, permitted as a public decorative asset. User-supplied covers still take priority and private curriculum resources remain protected. The image hover treatment respects reduced motion.

[Additional before-and-after visual comparison](docs/design-evidence/editorial-refinement.webp).

## Product-wide motion, typography and navigation pass

The Academy applies the reference quality bar to the whole interaction system rather than simply importing artwork: bespoke two-tone navigation icons, category-specific isometric course diagrams, purposeful easing and page arrivals, stronger interactive state and touch feedback, role-aware command navigation with shortcut and keyboard results, deliberate heading/body type hierarchy, and a refined editorial authentication layout. Operational screens share clearer controls, data tables, form focus, statuses, modal layers and empty states. All controls retain existing destinations, permissions and workflows.

The command palette and drawer are covered by new Playwright tests on desktop, tablet and mobile. The first accessibility scan identified a search label mismatch; the visible/accessible label was repaired using native text and a visually hidden label on narrow screens. No third-party services, secrets, database schema or production deployment settings were changed.

[Desktop command palette and mobile drawer visual evidence](docs/design-evidence/interaction-system.webp).
