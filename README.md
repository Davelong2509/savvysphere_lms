# SavvySphere Academy LMS

A dedicated learning platform for SavvySphere Academy. Phase 1 includes the application shell and the Supabase/PostgreSQL foundation. Phase 2 adds the responsive application shell and design system. The application preview runs without database credentials. The existing public Academy website has its own project and hosting.

## Run locally

Requires Node.js 24 and npm. The scaffold runs without credentials or a database.

```bash
npm ci
npm run dev
```

Open [the local app](http://localhost:3000). The default route opens the student preview. The sidebar links to the instructor and administration layouts. The account menu links to sign-in and checkout previews. `GET /api/health` returns the process liveness status. It does not check provider readiness.

## Verify

```bash
npm run verify
npx playwright install chromium
npm run test:e2e
```

The verification script runs lint, type checks, Vitest and the production build. Playwright launches that build on port 3100. Linux hosts missing browser system dependencies can use `npx playwright install --with-deps chromium`.

## Project references

| File | Purpose |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Persistent engineering instructions |
| [PROJECT_REQUIREMENTS.md](PROJECT_REQUIREMENTS.md) | Scope, acceptance criteria and phased delivery |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Runtime boundaries and integration design |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Implemented schema and entity relationship diagrams |
| [ACCESS_CONTROL.md](ACCESS_CONTROL.md) | Role, row, column and Storage access matrix |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | Design tokens, component inventory, routes and integration contracts |
| [SECURITY.md](SECURITY.md) | Implemented baseline and planned security controls |
| [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md) | Phase results, limitations and prerequisites |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Separate environment and release workflow |
| [TESTING.md](TESTING.md) | Local checks and future integration tests |
| [.env.example](.env.example) | Blank configuration inventory for later phases |
