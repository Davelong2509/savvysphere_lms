import "server-only";
import { declaredTier } from "@/features/security/deployment";
import { allowedRecipient } from "@/features/communications/provider";
import Stripe from "stripe";
import { createHash, createHmac } from "node:crypto";
import { accountOrigin, authConfig, previewMode } from "@/features/auth/config";
import { bindPaidGuest } from "./guest";
import { sendOnboardingEmail } from "@/features/auth/mail";
import { serviceClient } from "@/features/auth/client";
import { validUuid } from "@/features/auth/policy";
import { allowedCurrencies, checkoutState, isStripeTestKey, isTestSession, stripeReceiptUrl } from "./policy";

export function paymentSetup() {
  const database = authConfig();
  const boundScope = process.env.STRIPE_TEST_SUPABASE_URL;
  if (previewMode() || !database || !boundScope || database.url.replace(/\/$/, "") !== boundScope.replace(/\/$/, "")
    || process.env.STRIPE_MODE !== "test" || !isStripeTestKey(process.env.STRIPE_SECRET_KEY)
    || !process.env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_") || !process.env.SUPABASE_SECRET_KEY) return null;
  try { return { origin: accountOrigin(), webhook: process.env.STRIPE_WEBHOOK_SECRET }; }
  catch { return null; }
}

export function paymentConfigurationChecks() {
  const database = authConfig();
  const boundScope = process.env.STRIPE_TEST_SUPABASE_URL;
  let validOrigin = false;
  try { accountOrigin(); validOrigin = true; } catch { /* Keep the public checkout fail-closed. */ }
  return [
    { key: "sandbox", label: "Sandbox-only safeguards", ready: !previewMode() && process.env.STRIPE_MODE === "test" },
    { key: "stripe-key", label: "Stripe test API key", ready: isStripeTestKey(process.env.STRIPE_SECRET_KEY) },
    { key: "webhook", label: "Stripe webhook signing secret", ready: !!process.env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_") },
    { key: "database", label: "Isolated Supabase server access", ready: !!database && !!process.env.SUPABASE_SECRET_KEY
      && !!boundScope && database.url.replace(/\/$/, "") === boundScope.replace(/\/$/, "") },
    { key: "origin", label: "Academy return address", ready: validOrigin },
  ] as const;
}

export type CheckoutServiceIssue = "connected" | "not_configured" | "key_rejected" | "migration_needed" | "permission_denied" | "unavailable";

export function checkoutServiceIssue(error: { code?: string; status?: number } | null): CheckoutServiceIssue {
  if (!error) return "connected";
  if (error.status === 401 || error.code === "PGRST301" || error.code === "PGRST302") return "key_rejected";
  if (error.code === "PGRST202" || error.code === "42883") return "migration_needed";
  if (error.status === 403 || error.code === "42501") return "permission_denied";
  return "unavailable";
}

export function stripeTest() {
  if (!paymentSetup()) throw new Error("Stripe test setup is unavailable");
  return new Stripe(process.env.STRIPE_SECRET_KEY!, { timeout: 10_000, maxNetworkRetries: 1 });
}

let stripeProbe: { fingerprint: string; expires: number; result: Promise<boolean> } | undefined;

export async function stripeSandboxConnected() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!paymentSetup() || !isStripeTestKey(key)) return false;
  const fingerprint = createHash("sha256").update(key ?? "").digest("hex");
  const now = Date.now();
  if (stripeProbe?.fingerprint === fingerprint && stripeProbe.expires > now) return stripeProbe.result;
  const result = (async () => {
    try {
      const stripe = new Stripe(key!, { timeout: 4_000, maxNetworkRetries: 0 });
      const sessions = await stripe.checkout.sessions.list({ limit: 1 });
      return sessions.data.every((session) => session.livemode === false);
    } catch { return false; }
  })();
  // A short, process-local availability flag. Never cache sessions or order data.
  stripeProbe = { fingerprint, expires: now + 45_000, result };
  return result;
}

export function checkoutCurrencies() {
  return allowedCurrencies(process.env.STRIPE_ALLOWED_CURRENCIES);
}

export async function paymentOrder(id: string) {
  const { data, error } = await serviceClient().from("checkout_orders").select(
    "order_id,guest_digest,stripe_session_id,checkout_state,programme_title,course_title,registered_email,expires_at,orders!inner(reference,student_id,currency,total_minor,status)",
  ).eq("order_id", id).maybeSingle();
  if (error) throw new Error("Test order lookup failed");
  return data;
}

type PaymentOrder = NonNullable<Awaited<ReturnType<typeof paymentOrder>>>;

function checkoutUrl(value: string | null) {
  if (!value) return null;
  const url = new URL(value);
  if (url.origin !== "https://checkout.stripe.com" || url.username || url.password) throw new Error("Unexpected Stripe Checkout origin");
  return url.href;
}

function assertSession(session: Stripe.Checkout.Session, order: PaymentOrder) {
  if (session.livemode !== false || !isTestSession(session.id) || session.mode !== "payment"
    || session.client_reference_id !== order.order_id || session.metadata?.savvy_order !== order.order_id
    || session.currency?.toUpperCase() !== order.orders.currency || session.amount_total !== order.orders.total_minor
    || (order.stripe_session_id && order.stripe_session_id !== session.id)) throw new Error("Stripe session did not match the saved order");
}

export async function openStripeCheckout(order: PaymentOrder) {
  const stripe = stripeTest();
  if (order.orders.status !== "open") return null;
  if (!checkoutCurrencies().has(order.orders.currency)) throw new Error("Checkout currency is unavailable");
  if (order.stripe_session_id) {
    if (!isTestSession(order.stripe_session_id)) throw new Error("Live session rejected");
    const saved = await stripe.checkout.sessions.retrieve(order.stripe_session_id);
    assertSession(saved, order);
    return saved.status === "open" ? checkoutUrl(saved.url) : null;
  }
  const config = paymentSetup();
  if (!config) throw new Error("Stripe test setup is unavailable");
  const confirmation = new URL("/payment-confirmation", config.origin);
  confirmation.searchParams.set("reference", order.orders.reference);
  const cancelled = new URL(confirmation);
  cancelled.searchParams.set("return", "cancelled");
  const metadata = { savvy_order: order.order_id };
  const method: Stripe.Checkout.SessionCreateParams.AllowedPaymentMethodType[] = ["card"];
  if (order.orders.currency === "GBP" && process.env.STRIPE_TEST_BACS === "true") method.push("bacs_debit");

  const makeSession = () => stripe.checkout.sessions.create({
    mode: "payment", client_reference_id: order.order_id, metadata, customer_email: order.registered_email,
    success_url: confirmation.href, cancel_url: cancelled.href, allowed_payment_method_types: method,
    expires_at: Math.floor(Date.parse(order.expires_at) / 1000),
    payment_intent_data: { metadata },
    line_items: [{ quantity: 1, price_data: {
      currency: order.orders.currency.toLowerCase(), unit_amount: order.orders.total_minor,
      product_data: { name: `${order.programme_title} · ${order.course_title}`.slice(0, 250) },
    } }],
  }, { idempotencyKey: `savvy-test-checkout-${order.order_id}` });
  let stripeSession: Stripe.Checkout.Session;
  try { stripeSession = await makeSession(); }
  catch (error) {
    if (error instanceof Stripe.errors.StripeInvalidRequestError && error.param === "expires_at"
      && Date.parse(order.expires_at) < Date.now() + 30 * 60 * 1000) {
      const { error: closeError } = await serviceClient().rpc("lms_checkout_close_unlinked", { target: order.order_id });
      if (!closeError) return null;
    }
    throw error;
  }
  assertSession(stripeSession, order);
  const { data, error } = await serviceClient().rpc("lms_checkout_attach", { target: order.order_id, session_id: stripeSession.id });
  if (error || !data) throw new Error("Could not link Stripe Checkout");
  return stripeSession.status === "open" ? checkoutUrl(stripeSession.url) : null;
}

export const paymentEvents = new Set([
  "checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed",
  "checkout.session.expired", "payment_intent.succeeded", "payment_intent.payment_failed", "payment_intent.processing",
  "payment_intent.canceled", "charge.refunded", "refund.created", "refund.updated", "refund.failed",
  "charge.dispute.created", "charge.dispute.updated", "charge.dispute.closed",
]);

function resourceId(value: string | { id: string } | null | undefined) {
  return typeof value === "string" ? value : value?.id;
}

function eventObjectId(event: Stripe.Event) {
  const object = event.data.object;
  return "id" in object && typeof object.id === "string" ? object.id : undefined;
}

export async function eventOrder(event: Stripe.Event) {
  const resource = event.data.object as Stripe.Checkout.Session | Stripe.PaymentIntent | Stripe.Charge | Stripe.Refund | Stripe.Dispute;
  if (event.type.startsWith("checkout.session.") || event.type.startsWith("payment_intent.")) {
    return (resource as Stripe.Checkout.Session | Stripe.PaymentIntent).metadata?.savvy_order;
  }
  const paymentIntent = resourceId((resource as Stripe.Charge | Stripe.Refund | Stripe.Dispute).payment_intent);
  if (!paymentIntent || !/^pi_[A-Za-z0-9]+$/.test(paymentIntent)) return null;
  const intent = await stripeTest().paymentIntents.retrieve(paymentIntent);
  if (intent.livemode !== false) throw new Error("Live intent rejected");
  return intent.metadata.savvy_order;
}

export async function reconcileStripe(order: PaymentOrder, event?: Stripe.Event) {
  const id = order.stripe_session_id;
  if (!id || !isTestSession(id)) throw new Error("Stripe session is not linked");
  if (event?.type.startsWith("checkout.session.") && eventObjectId(event) !== id) throw new Error("Mismatched checkout event");
  const service = serviceClient();
  const observation = await service.rpc("lms_checkout_observation");
  if (observation.error || !observation.data) throw new Error("Could not sequence Stripe event");
  const stripe = stripeTest();
  const session = await stripe.checkout.sessions.retrieve(id, { expand: ["payment_intent.latest_charge"] });
  assertSession(session, order);
  const intent = session.payment_intent as Stripe.PaymentIntent | null;
  if (intent && (typeof intent === "string" || intent.livemode !== false || intent.metadata.savvy_order !== order.order_id
    || intent.amount !== order.orders.total_minor || intent.currency.toUpperCase() !== order.orders.currency)) {
    throw new Error("Stripe intent did not match the checkout");
  }
  if (event?.type.startsWith("payment_intent.") && eventObjectId(event) !== intent?.id) {
    throw new Error("Stripe intent event arrived before checkout linkage");
  }
  const charge = intent?.latest_charge;
  if (typeof charge === "string") throw new Error("Stripe charge expansion unavailable");
  if (charge && (charge.livemode !== false || resourceId(charge.payment_intent) !== intent?.id)) throw new Error("Mismatched Stripe charge");
  if (session.payment_status === "paid" && (!intent || intent.status !== "succeeded" || !charge?.paid || !charge.captured
    || intent.amount_received !== order.orders.total_minor)) throw new Error("Stripe has not confirmed captured funds");

  let refunded = 0;
  let dispute: Stripe.Dispute.Status | null = null;
  let pendingAdverseEvent = false;
  if (intent && charge?.paid) {
    const results = await Promise.all([
      stripe.refunds.list({ payment_intent: intent.id, limit: 100 }).autoPagingToArray({ limit: 500 }),
      stripe.disputes.list({ payment_intent: intent.id, limit: 100 }).autoPagingToArray({ limit: 500 }),
    ]);
    if (results.some((items) => items.length >= 500 || items.some((item) => "livemode" in item && item.livemode !== false))) {
      throw new Error("Stripe adjustments require review");
    }
    const [refunds, disputes] = results;
    if (event?.type.startsWith("refund.") && !refunds.some((refund) => refund.id === eventObjectId(event))) pendingAdverseEvent = true;
    if (event?.type.startsWith("charge.dispute.") && !disputes.some((item) => item.id === eventObjectId(event))) pendingAdverseEvent = true;
    if (charge.disputed && !disputes.length) pendingAdverseEvent = true;
    if (pendingAdverseEvent) throw new Error("Stripe adjustments are not yet readable");
    refunded = refunds.filter((refund) => refund.status === "succeeded").reduce((sum, refund) => sum + refund.amount, 0);
    dispute = disputes.find((item) => item.status === "lost")?.status ??
      disputes.find((item) => !["won", "warning_closed"].includes(item.status))?.status ?? disputes[0]?.status ?? null;
  }
  if (event && /^(refund\.|charge\.(refunded|dispute\.))/.test(event.type) && (!intent || !charge?.paid)) {
    throw new Error("Stripe adjustment has no captured charge");
  }
  const state = checkoutState(session.status, intent?.status, session.payment_status, refunded, order.orders.total_minor,
    dispute, !!intent?.last_payment_error || event?.type === "checkout.session.async_payment_failed");
  const { error } = await service.rpc("lms_checkout_apply", {
    target: order.order_id, session_id: id, event_id: event?.id ?? `reconcile-${order.order_id}-${observation.data}`,
    event_type: event?.type ?? "stripe.test_reconciled", version: observation.data,
    event_time: new Date(event ? event.created * 1000 : Date.now()).toISOString(),
    snapshot: {
      state, currency: order.orders.currency, total: session.amount_total, intent: intent?.id ?? null, refunded, dispute,
      receipt: stripeReceiptUrl(charge?.receipt_url), settled: charge && intent?.status === "succeeded"
        ? new Date(charge.created * 1000).toISOString() : null, session_status: session.status,
    },
  });
  if (error) throw new Error("Stripe state could not be recorded");
  if (state === "paid" && order.guest_digest && !order.orders.student_id) await bindPaidGuest(order.order_id);
}

export async function deliverCheckoutEmail(target: string) {
  if (!paymentSetup() || process.env.PAYMENT_TEST_EMAILS !== "true" || !process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) return;
  if (!validUuid(target)) return;
  const service = serviceClient();
  const { data, error } = await service.rpc("lms_checkout_email_claim", { target });
  if (error) throw new Error("Checkout email queue unavailable");
  await Promise.all((data ?? []).map(async (entry) => {
    if (declaredTier() === "staging" && !allowedRecipient(entry.recipient)) throw new Error("Recipient is outside the staging allowlist");
    const secret = process.env.PAYMENT_QUEUE_SECRET;
    const order = await paymentOrder(entry.order_id);
    if (order?.guest_digest) {
      if (!secret || secret.length < 32) throw new Error("Guest invitation queue is not configured");
      const token = createHmac("sha256", secret).update(`academy-guest-invitation:${entry.order_id}`).digest("base64url");
      const digest = createHash("sha256").update(token).digest("hex");
      const invitation = await service.rpc("lms_guest_invitation", { target: entry.order_id, digest });
      if (invitation.error) throw new Error("Guest invitation could not be issued");
      if (!invitation.data) throw new Error("Guest invitation is unavailable");
      if (invitation.data !== "00000000-0000-0000-0000-000000000000") {
        await sendOnboardingEmail(entry.recipient, token, invitation.data);
        const sent = await service.rpc("lms_checkout_email_sent", { target: entry.order_id });
        if (sent.error) throw new Error("Checkout mail could not be marked sent");
        return;
      }
    }
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json",
        "Idempotency-Key": `savvy-test-enrolment-${entry.order_id}` },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [entry.recipient], subject: "SavvySphere Academy test enrolment confirmed",
        text: `Your test enrolment is approved. Sign in with your existing Academy account at ${new URL("/sign-in", accountOrigin())}. This was a Stripe sandbox transaction.` }),
      cache: "no-store", signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error("Checkout confirmation email was not accepted");
    const sent = await service.rpc("lms_checkout_email_sent", { target: entry.order_id });
    if (sent.error) throw new Error("Checkout mail could not be marked sent");
  }));
}
