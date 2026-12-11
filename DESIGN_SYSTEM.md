# SavvySphere Academy design system

## Visual language

Warm paper and soft grey-plum borders establish the reading surface. Aubergine anchors navigation. Muted plum identifies the current route, focus, progress and primary actions. Green-grey is reserved for success and muted rose for errors. Body text and live dashboard headings use Plus Jakarta Sans Variable. Newsreader Variable marks editorial headings and certificates. The dashboard uses labelled Lucide icons and shares the core tokens, forms and data-table components.

| Token | Value | Use |
| --- | --- | --- |
| Canvas | `#f7f5f2` | Workspace background |
| Surface | `#fffdfa` | Reading panels, forms and tables |
| Ink | `#271f26` | Primary text |
| Secondary text | `#685e66` | Descriptions, dates and supporting labels |
| Aubergine | `#261b26` | Navigation rail |
| Plum | `#643a60` | Primary controls and progress |
| Pale plum | `#eee3ed` | Selected surfaces and relevant statuses |

The supplied SavvySphere logo is included in `public/academy`. Navigation and the favicon use a cropped mark from the same artwork. The course cover is an original generated editorial illustration. Learner names, progress, prices, payment references, teaching events, sample lesson video and learning files are development fixtures.

## Pattern inventory

| Components | Where they are exercised |
| --- | --- |
| Buttons, links, input fields, select and status | Sign-in, account settings, checkout, admin and calendar |
| Sidebar, responsive navigation and profile dropdown | All workspace pages |
| Search, notifications and modal dialogs | Workspace header and schedule |
| Confirmation dialogs | Preview assignment submission and access approval |
| Tables and bar charts | Instructor and administration |
| Course cards and progress indicators | Dashboard and My learning |
| Video player, captions and downloadable resources | Course room |
| Calendar and event details | Schedule |
| File chooser, validation and confirmation | Assignment preview |
| Empty, skeleton and error states | Filtered lists, route loading, unavailable content and route errors |

Prefer semantic native elements for focus and keyboard behaviour. Dialogs use the browser's modal focus management. The navigation menu traps focus by making the workspace inert while the mobile drawer is open. Navigation transitions use a short position offset and keep text at full contrast. Respect reduced motion. The mobile course outline collapses before the player, and tables scroll within labelled regions.

## Routes and data contracts

| Route | Future integration |
| --- | --- |
| `/sign-in` | Supabase Auth and secure session establishment |
| `/student`, `/student/courses` | Current learner, enrolments, entitlements and progress |
| `/student/calendar`, `/student/resources` | Cohort schedule and authorised learning resources |
| `/learn/[lesson]` | RLS-authorised lesson projection, signed playback and assignment uploads |
| `/instructor` | Assigned cohorts, eligible submissions and feedback |
| `/admin` | Authorised payment summaries and audited enrolment approval |
| `/checkout` | Verified offering and price, server-created Stripe Checkout session |
| `/payment-confirmation` | Server-verified payment state and current approval state |
| `/settings` | Current user's profile and authorised preference update |

The fixture module uses the generated database types for the lesson record fields and delivery mode. Live queries belong in a server-side data layer and must apply the existing RLS and column grants. Preview navigation and local UI state confer no permissions. The production implementation should use database-generated identifiers and authoritative payment and entitlements data. Keep joins, uploads and signed URLs behind the current user's scope.

## References

The design study drew on navigational hierarchy and consistency, task-focused checkout, educational pacing and accessible visual fundamentals. [Linear redesign](https://linear.app/now/how-we-redesigned-the-linear-ui) · [Stripe documentation](https://docs.stripe.com/) · [Notion sidebar](https://www.notion.com/help/navigate-with-the-sidebar) · [Coursera](https://www.coursera.org/) · [MasterClass](https://www.masterclass.com/) · [LearnWorlds course player](https://support.learnworlds.com/support/solutions/articles/12000053451-how-to-customize-your-course-player-and-course-navigation) · [Vercel Geist](https://vercel.com/geist/introduction) · [HorizonX](https://horizonx.so/)

## Premium learning update

See [Design review](DESIGN_REVIEW.md) for reference research, the original audit and visual comparisons. The core workspace now uses compact sans-serif headings, neutral surfaces, grouped role navigation and one classroom-specific shell. Course artwork uses an approved cover first, then the existing governance artwork or an abstract category treatment. The reusable classroom, academic planner and course artwork components consume existing authorised data and preserve provider entry points.
