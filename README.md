# SavvySphere Academy LMS

A dedicated learning platform for SavvySphere Academy. Phase 1 includes the application shell and the Supabase/PostgreSQL foundation. Phase 2 adds the responsive application shell and design system. Phase 3 adds the private account and access flows. Phase 4 adds real curriculum authoring, release and learning controls. Phase 5 adds database-backed student, instructor and administration dashboards. Phase 6 adds test-only Stripe Checkout and payment-backed enrolment. Set `LMS_PREVIEW_MODE=true` to run the local design preview without credentials. The existing public Academy website has its own project and hosting.

## Run locally

Requires Node.js 24 and npm. The scaffold runs without credentials or a database.

```bash
npm ci
npm run dev
```

Open [the local app](http://localhost:3000). By default the app requires Supabase configuration and shows sign-in. In design preview mode the sidebar links to the sample Instructor and Administration workspaces. `GET /api/health` returns the process liveness status. It does not check provider readiness.

## Verify

```bash
npm run verify
npx playwright install chromium
npm run test:e2e
```

The verification script runs lint, type checks, Vitest and the production build. Playwright launches that build on ports 3100 and 3101 for the preview and private-mode projects. Linux hosts missing browser system dependencies can use `npx playwright install --with-deps chromium`.

## Project references

| File | Purpose |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Persistent engineering instructions |
| [PROJECT_REQUIREMENTS.md](PROJECT_REQUIREMENTS.md) | Scope, acceptance criteria and phased delivery |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Runtime boundaries and integration design |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Implemented schema and entity relationship diagrams |
| [PAYMENTS.md](PAYMENTS.md) | Sandbox Checkout, reconciliation, approvals and test setup |
| [DASHBOARDS.md](DASHBOARDS.md) | Dashboard workflows, reporting definitions and access |
| [CURRICULUM.md](CURRICULUM.md) | Staff editor, releases, progress and curriculum integration |
| [AUTHENTICATION.md](AUTHENTICATION.md) | Auth configuration, invitations, staff controls and verification |
| [ACCESS_CONTROL.md](ACCESS_CONTROL.md) | Role, row, column and Storage access matrix |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | Design tokens, component inventory, routes and integration contracts |
| [SECURITY.md](SECURITY.md) | Implemented baseline and planned security controls |
| [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md) | Phase results, limitations and prerequisites |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Separate environment and release workflow |
| [TESTING.md](TESTING.md) | Local checks and future integration tests |
| [.env.example](.env.example) | Blank configuration inventory for later phases |

- [Phase 8 assessment, assignment and resource library workflows](ASSESSMENTS.md)
- [Phase 9 communications and certificate setup](COMMUNICATIONS.md)

- [Zoom live classroom and worker setup](ZOOM.md)

## Release and user guides

- [Staging and deployment checklist](STAGING.md)
- [Security and readiness audit](RELEASE_AUDIT.md)
- [Administrator guide](guides/ADMINISTRATOR.md)
- [Instructor guide](guides/INSTRUCTOR.md)
- [Student guide](guides/STUDENT.md)
- [Privacy operations](PRIVACY_OPERATIONS.md)
