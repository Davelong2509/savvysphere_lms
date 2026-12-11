# Phase 3 authentication and authorisation

## Configure the development environment

Use a dedicated Supabase development stack. Set `LMS_PREVIEW_MODE=false`, the Supabase URL and publishable key, and `APP_URL` in the app. Use a secure canonical HTTPS origin outside localhost. Set `SUPABASE_SECRET_KEY` for the trusted account-management endpoints. For enrolment invitations, also set `RESEND_API_KEY` and `EMAIL_FROM` with a verified sender. Keep API keys server-side.

Keep public email registration enabled, email confirmation required, anonymous sign-ins disabled and TOTP enrolment and verification enabled. Set the provider password minimum to 12, enable secure password changes and use a short email token lifetime. Set the Site URL to the canonical application origin and allow the exact `/account/confirm` and `/account/reset-password` routes. The reset handler supports Supabase's default PKCE `code` callback as well as the `.TokenHash` flow used by the optional custom templates in [supabase/templates](supabase/templates). To customise templates, configure Supabase SMTP first. The app sends Academy enrolment invitations separately through Resend.

Apply the migrations in order to the dedicated database after taking a backup and verifying the environment. Leave `lms_private` out of Data API exposed schemas. Bootstrap the first Super Administrator by verifying their Auth email and assigning `super_admin` to their UUID through a trusted migration/operator session. The user enrols a TOTP authenticator on first staff sign-in. Staff dashboard operations cannot grant Admin or Super Administrator. An authorised operator handles those roles.

## Sign-in and access

- Registration provisions only the Student role and profile. A verified, current Supabase session can open the learner workspace even with zero enrolments.
- Protected pages and API endpoints validate the Supabase JWT and query current server-side identity. A restrictive RLS policy checks the confirmed account, server-side session record, suspension and MFA assurance on each scoped database operation. Administrators require a verified TOTP session. Learners can opt in to TOTP, after which AAL2 is required for that learner's protected access.
- The student dashboard uses enrolments for the signed-in account. Lessons and documents are fetched by individual UUID through a user-scoped client. Instructor records use assigned cohorts. Missing and inaccessible resources have the same response. Resource files are downloaded through private Storage RLS with the user's bearer session.
- Administrator pages check the role and MFA before reading activity or using the trusted service client. Restricted operations recheck actor and target in PostgreSQL. Suspension revokes all existing Auth sessions and blocks protected access. Restore requires a new sign-in. Applications outside the LMS that share the Supabase project must enforce their own authorisation policies.
- Registration, password reset and sign-in messages avoid account discovery. Password and invitation flows use POST for token consumption. Token routes send a no-referrer policy. Never log link query strings or include credential-reset and invitation routes in third-party analytics.

## Enrolment administration

1. Existing pending order-linked enrolment. Use **Approve and invite**. The transaction verifies a confirmed order and a sufficient successful payment before approving and activating the entitlement.
2. Sponsored enrolment. Use **Assign programme and invite** for an existing account or a passwordless, unconfirmed account at the stated email. An administrator explicitly assigns a published offering and its cohort where required.
3. A 24-hour invitation is sent to the account's registered email. The database stores only its digest. Resend invalidates earlier links and is throttled. The delivery log records provider acceptance or an error without storing the link.
4. Existing account holders sign in and claim the matching invitation. New accounts establish a password after proving email possession through their invitation and a Supabase-generated OTP. Offerings are listed in **My learning** and visible lessons are determined by RLS.
5. If email delivery fails after approval, the approval remains recorded. Use **Resend invitation** after checking delivery configuration. If provider verification fails after a token is consumed, a fresh invitation or password reset is required.

Account operations cover suspension, restoration, instructor grant/removal, instructor cohort assignment and review of recent app account/enrolment events. Remove-instructor clears cohort assignments. The latest 40 events appear in the portal. Supabase's Auth logs remain the provider-level source for authentication events and are reviewed separately.

## Verification before a live launch

Exercise each email workflow with a real development mailbox. Confirm signup, sign in, reset an existing password and verify the old session is invalid. Invite a new account, set its password, then assign a second programme to that same email. Check role redirects for Student, Instructor and Administrator. Verify Admin and opted-in learner TOTP challenges. Attempt another learner's lesson and resource IDs through both the app and Supabase Data API. Check direct Storage downloads after revocation. Review auth rate limits, abuse protection, mail delivery, required headers and operational audit retention for the target deployment.

Do not connect the static Sites design preview to Supabase or email services. Authenticated routes require the Next.js server. No automatic provider or database changes are required to view the existing Phase 2 preview.

[Supabase SSR and cookies](https://supabase.com/docs/guides/auth/server-side/creating-a-client) · [Email templates](https://supabase.com/docs/guides/auth/auth-email-templates) · [Supabase sessions](https://supabase.com/docs/guides/auth/sessions) · [TOTP](https://supabase.com/docs/guides/auth/auth-mfa/totp) · [Resend Send Email](https://resend.com/docs/api-reference/emails/send-email)

For personally delivered onboarding, open the verified order in **Payments**, approve the enrolment, then use **Generate secure onboarding link**. Staff deliver the 24-hour link to the registered address through the Academy mailbox. This action records issuance and makes no call to the mail provider.
