# Testing

## Phase 1 commands

| Command | Coverage |
| --- | --- |
| `npm run lint` | ESLint with Next.js, TypeScript and Core Web Vitals rules. |
| `npm run typecheck` | Next.js route type generation and strict TypeScript. |
| `npm test` | Vitest unit check for the minimal uncached liveness response. |
| `npm run build` | Next.js production build. |
| `npm run test:e2e` | Playwright desktop and mobile Chromium smoke tests against the production build. |

Run `npm ci`, `npm run verify`, `npx playwright install chromium`, then `npm run test:e2e` locally. Keep port 3100 free for Playwright. GitHub Actions installs Chromium and its Linux dependencies. The smoke checks cover keyboard focus, overflow, the marketing link destination and baseline response headers. A full WCAG 2.2 AA audit is part of later release verification.

## Future integration verification

| Area | Priority cases |
| --- | --- |
| Identity and RLS | Anonymous, learner, instructor and admin roles, session expiry, direct database access rules, cross-cohort isolation, restricted mutations. |
| Course delivery | Self-paced access on approval, cohort release boundary cases, previous lessons and recordings, revoked access, signed-resource expiry. |
| Payments and email | Checkout success and failure, signed events, duplicate and out-of-order delivery, refund/dispute state, invite expiry and email retry. |
| Video and Zoom | Real test session, signed playback, Zoom recording availability, import retry and duplicate prevention, private assets and caption delivery. |
| Assessments | Deadline and timezone boundaries, failed or duplicate uploads, feedback visibility and certificate eligibility. |
| Accessibility and performance | Keyboard and screen reader flows, contrast, zoom and reflow, representative mobile network speeds. |

Use synthetic fixtures and isolated provider accounts. Record which provider paths used actual test credentials in DEVELOPMENT_PROGRESS.md.

## Tooling references

[Next.js App Router](https://nextjs.org/docs/app/getting-started/installation) · [Tailwind CSS with Next.js](https://tailwindcss.com/docs/installation/framework-guides/nextjs) · [Vitest](https://vitest.dev/guide/) · [Playwright web server](https://playwright.dev/docs/test-webserver) · [GitHub Actions for Node.js](https://docs.github.com/en/actions/tutorials/build-and-test-code/nodejs)
