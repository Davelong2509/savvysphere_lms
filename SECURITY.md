# Security and privacy

## Current baseline

The app shell stores no learner data, accepts no writes and requires no credentials. The database migrations implement RLS, explicit grants, server-owned permission assignments and private Storage policies. See [ACCESS_CONTROL.md](ACCESS_CONTROL.md) for the enforced scopes. It disables the framework identification header and sets response headers for MIME sniffing, framing, referrer policy and search indexing. Search indexing directives are advisory. Limit hosted preview access through the hosting platform if previews are later enabled.

## Authentication enforcement

Session cookies are HTTP-only and use Secure on HTTPS. Staff actions are MFA-gated. Email confirmation and current-session checks are enforced by RLS, with role and cohort scope applied to each protected resource. Passwordless invitations use random 256-bit tokens with SHA-256 digests, a bounded lifetime and one-time consumption. The invite itself never changes payment status or existing passwords. See [AUTHENTICATION.md](AUTHENTICATION.md).

## Controls to implement with protected features

- Verify authentication and authorisation at each protected operation. Treat browser values, URLs and provider metadata as untrusted. Keep staff roles restricted and require MFA for privileged accounts before launch.
- Exercise the existing policies through real Auth, Data API and Storage requests before deployment. Keep private responses out of shared caches. Return short-lived signed URLs only after access checks and test their remaining validity after revocation.
- Verify webhook signatures against the original request body where required by the provider. Implement timestamp and replay handling, exact deduplication and transaction-safe updates. Record attempts without retaining unnecessary personal data.
- Enforce upload size, allowed format, file signature and ownership. Quarantine uploads pending review or scanning as appropriate. Rate-limit costly and sensitive endpoints.
- Configure TLS, review HSTS at the hosting layer and introduce a scoped Content Security Policy once supported provider origins are known. Test embeds and interactive flows against the deployed headers.
- Keep secrets out of client code, logs, artifacts and source. Scope provider credentials per environment. Document rotation, alert ownership, backup recovery and incident handling before release.

## UK data protection design

Inventory collected data, staff and provider access, processing purposes, retention and deletion. Confirm controller and processor responsibilities, lawful bases, privacy notices, processor contracts and international transfer arrangements with the Academy before launch. Plan access, correction and deletion requests, documented retention for payments and awards, and a recording notice for live classes. Evaluate whether a DPIA is required. Keep real learner data and recordings out of development by default.

See the [ICO guidance on data protection by design and by default](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/guide-to-accountability-and-governance/data-protection-by-design-and-by-default/).


Curriculum uploads use narrowly scoped signed upload tickets and private buckets. A separate database write rechecks staff authority and the expected object path before attaching a file. Learner asset endpoints use the verified user's scoped access, including on byte-range requests. Curriculum ordering and prerequisite mutations are transactional.

## Dashboard boundaries

The reporting and grading operations use a current confirmed session and database permissions. Course staff access is scoped separately for a named cohort and for explicitly assigned self-paced courses. Revenue exports contain aggregates and were checked with student, instructor and administrator sessions. Certificate and coursework APIs enforce the current caller’s ownership and clearance. Audit actions contain record identifiers and avoid raw feedback, URL values and secrets.

## Stripe sandbox boundaries

Payment processing requires sandbox keys and test objects. Checkout receipts, payer names, emails and references are served only through an authorised learner or billing operator context. The webhook verifies the raw body with the Stripe SDK. Event logs record IDs and error categories. Stripe hosts card entry.

Phase 9 uses recipient-scoped notification policies, private lease-based email jobs and raw-payload checks for signed provider events. Invitation and recovery links never enter the scheduled mail queue. Certificate PDFs require the owner session. Public verification is restricted to an exact opaque reference and omits full names, enrolment details, grades, signature assets and revoked learner data.

Zoom attendee links are excluded from ordinary schedule reads and released through an authenticated time and cohort check. Host links are never stored. Recording import signs and validates events before queueing identifiers. Zoom file authorisation and Bunny upload credentials remain on the worker. Learner playback uses the protected library and current cohort access.

## Phase 11 controls

The app applies atomic per-subject limits to sign-in, password recovery and checkout when the service secret and database function are available. Review Auth provider limits and platform ingress separately. Pseudonymous limiter rows expire through the communications job. Zoom and Resend webhook routes bound the incoming body before verifying signatures. The workspace privacy request API enforces ownership and super administrator review in PostgreSQL. Account downloads and diagnostics use private no-store responses. See the [release audit](RELEASE_AUDIT.md) for verified boundaries and pending hosted checks.
