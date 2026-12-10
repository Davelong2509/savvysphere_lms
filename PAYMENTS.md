# Payments and enrolment

Phase 6 implements Stripe Checkout for one-time sandbox payments. Use an isolated Academy test database and Stripe sandbox. The application accepts test and restricted test credentials and rejects live keys, webhook events and Checkout Sessions. Instalment billing stays disabled.

## Sandbox configuration

| Setting | Purpose |
| --- | --- |
| STRIPE_MODE=test | Enables processing when the rest of the sandbox configuration is present. |
| STRIPE_TEST_SUPABASE_URL | Must match the application’s isolated Supabase URL. Checkout fails closed when the binding differs. |
| STRIPE_SECRET_KEY | Test key stored on the server. A restricted key needs Checkout Sessions read/write and read access to Payment Intents, charges, refunds and disputes. |
| STRIPE_WEBHOOK_SECRET | Signing secret for the sandbox endpoint or Stripe CLI listener. |
| STRIPE_ALLOWED_CURRENCIES=GBP | Comma-separated allowlist. Each currency also needs a current offering price in minor units. |
| STRIPE_TEST_BACS=false | Enables GBP Bacs Direct Debit when true and supported by the sandbox’s payment-method configuration. |
| APP_URL and Supabase credentials | Application origin, publishable key and server secret for the isolated database and Auth project. |
| SUPPORT_WHATSAPP_NUMBER | Optional business number in international format. |
| ACADEMY_TERMS_URL and ACADEMY_PRIVACY_URL | HTTPS links for Academy policies. Checkout records the sandbox policy version and acceptance time. |
| PAYMENT_TEST_EMAILS=false | Enables controlled email delivery when true. Use test mailboxes, RESEND_API_KEY and EMAIL_FROM. Configure a random PAYMENT_QUEUE_SECRET of at least 32 characters for retries. |

Set the sandbox webhook destination to **/api/payments/stripe-webhook**. For local development, use the Stripe CLI to forward to localhost:3000/api/payments/stripe-webhook. Use the signing secret for that particular listener or sandbox endpoint. Subscribe to Checkout completion, delayed success/failure and expiry, Payment Intent success/failure/processing/cancellation, charge refunds, refund changes, and dispute creation/update/closure. The full names are listed in **src/features/payments/stripe.ts**.

The public checkout displays the order of events and the approval rule for the selected path. After a learner selects a path, its readiness panel distinguishes a server-to-Stripe sandbox API check, the private Academy order/account service, and whether a webhook signing secret is configured. The API check is a read-only request made with the server-side test key. If the server-side Supabase probe fails, the continue button remains disabled and the page identifies whether the Preview key was rejected, the guest-checkout migration or service grant is missing, or Supabase is unavailable. Correct the server secret and database binding only in Vercel's `development` Preview environment, then redeploy that Preview. A configured webhook secret is only a configuration check: webhook delivery is not verified until Stripe delivers a signed test event and the matching test order is reconciled in the Academy.

## Operational workflows

- Publish a programme, course, offering and active price in Curriculum. Tutor-led offerings also need a published cohort. Guests can compare paths, review a server-priced order and pay before creating an account. Courses with prerequisites require an eligible signed-in account.
- The Stripe return page reads verified order status. For guests, the browser that started checkout must present its private cookie. A payment reference alone does not identify or authorise the buyer.
- After verified payment, the server reuses the matching Academy account or prepares an unconfirmed account without a password. Automatic approval sends eligible new learners an invitation. Staff approve manual enrolments and send their invitations from the Sandbox Orders page. A learner can then set a password and access the purchased offering and cohort.
- Disable public signups in hosted Supabase Auth as well as in the local configuration. For sandbox invitation email, configure Resend, a verified sender, `PAYMENT_TEST_EMAILS=true` and `PAYMENT_QUEUE_SECRET`. Keep that secret stable while the queue has pending orders.
- Signed events trigger a fresh read of the linked Stripe Session, Payment Intent, captured charge and applicable adjustments. Order, payment and event updates commit together. Eligible automatic approvals activate access. Manual purchases stay pending and alert administrators in-app. Staff can approve or reject the enrolment, reassign a pending cohort and send or resend a secure invitation.
- The confirmation page reads order status. A verified paid order can offer an optional WhatsApp message with the learner name, programme and order reference. Stripe receipts become available when Stripe supplies the receipt URL.
- Returning from Checkout leaves the session available to resume. Explicit cancellation expires the Stripe session and reconciles the result. Staff can refresh the provider status in the sandbox orders portal.
- Initiate refunds and handle disputes in the Stripe sandbox. By default the LMS suspends affected access for review. A Super Administrator can configure revocation on full refunds and disputes. Partial refunds use suspension and review. After a dispute is won, staff can review and restore a suspended entitlement if payment remains intact. Rejected enrolments keep their payment records.
- The restricted CSV contains aggregate test amounts by currency. Net means captured amounts less confirmed refunds before fees. Currencies with open or lost disputes withhold the net figure.
- Automatic approval emails use a durable queue with bounded retries. When controlled delivery is enabled, a scheduler can POST to **/api/payments/email-queue** with the configured Bearer secret. Staff can also check a particular order’s queue. The queue retries for up to 23 hours. After that, staff can send a fresh secure invitation.

## Stripe sandbox acceptance

| Case | Acceptance |
| --- | --- |
| Success and receipt | Use Stripe’s successful test card. Verify the GBP amount, order reference, receipt and account history. |
| Duplicate delivery | Resend the event from the sandbox or CLI. Verify that order, payment and enrolment remain singular. |
| Decline and cancellation | Use a declined test card. Return to the LMS and cancel the open session. Verify failed and cancelled states without access. |
| Delayed payment | Enable a supported sandbox method. Confirm that the order stays in processing until the successful event. |
| Refund and disputes | Issue partial and full test refunds and use Stripe’s dispute test methods. Confirm the resulting status, refund-net report and entitlement policy. |
| Access and interrupted onboarding | Check the reference with a different account. Repeat a purchase with an existing learner, then interrupt Checkout or onboarding and recover the order when signed in. |
| Release | Keep the sandbox away from production data and the Academy marketing site. A separate live integration requires completed merchant verification and explicit approval. |

Official references [Stripe sandbox testing](https://docs.stripe.com/testing) · [Checkout fulfilment](https://docs.stripe.com/checkout/fulfillment.md?ui=full-page) · [Webhook signatures and events](https://docs.stripe.com/webhooks) · [Stripe idempotency](https://docs.stripe.com/api/idempotent_requests) · [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys)
