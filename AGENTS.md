# SavvySphere Academy development instructions

- Keep the LMS in this dedicated repository. The public Academy marketing site is a separate project. Leave its code, domains, integrations and deployment settings intact.
- Use the `development` branch or an isolated feature branch targeting it. Commit work at every phase close. Obtain explicit owner approval before any merge or production deployment.
- Keep changes within the active phase. Preserve normal entry points and existing behaviour. Use strict TypeScript, idiomatic Next.js App Router, and the lightest dependency set that meets the requirements.
- Review current official provider documentation before implementation. Record relevant provider settings, setup steps and the actual level of verification.
- Make every visible action functional. Use dedicated local or test fixtures for seed data. Keep client environments and live systems free of demo records and real customer data in non-production environments.
- Validate mutations and authorise each protected operation server-side. Add explicit RLS and Storage policies through versioned migrations. Test forbidden paths and cross-user and cross-cohort access. Never expose privileged keys or log tokens, signed URLs or sensitive learner information.
- Derive access from the authenticated user and current enrolment. Verify provider events before side effects. Keep retries idempotent and transitions auditable.
- Build responsive interfaces with semantic HTML, keyboard and screen-reader access, and WCAG 2.2 AA as the acceptance target. Use British English. Store timestamps in UTC and display course schedules with an explicit time zone.
- Before completing each phase, run relevant tests, lint, type checks and the production build. Document results, limits and missing credentials in `DEVELOPMENT_PROGRESS.md`. Update requirements, architecture, schema, security, testing, deployment and `.env.example` when their contracts change.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
