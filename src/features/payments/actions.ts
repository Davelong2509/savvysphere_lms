"use server";

import { allowAccountAction } from "@/features/security/rate-limit";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { previewMode } from "@/features/auth/config";
import { serviceClient } from "@/features/auth/client";
import { guestBrowser, guestStatus } from "./guest";
import { identity, requireIdentity } from "@/features/auth/identity";
import { validEmail, validUuid } from "@/features/auth/policy";
import type { FormResult } from "@/features/auth/actions";
import { discountCode, isTestSession } from "./policy";
import { checkoutCurrencies, deliverCheckoutEmail, openStripeCheckout, paymentOrder, paymentSetup, reconcileStripe, stripeTest } from "./stripe";

export async function createCheckout(_state: FormResult, form: FormData): Promise<FormResult> {
  if (!paymentSetup()) return { error: "Stripe test checkout is awaiting configuration." };
  const user = await identity() ? await requireIdentity("student") : null;
  const email = user ? null : validEmail(form.get("email"));
  const programme = form.get("programme");
  const price = form.get("price");
  const cohort = form.get("cohort");
  const name = form.get("name");
  const phone = form.get("whatsapp");
  const code = form.get("discount");
  const total = form.get("total");
  if ((!user && !email) || !validUuid(programme) || !validUuid(price) || (cohort && !validUuid(cohort)) ||
    typeof name !== "string" || !name.trim() || name.trim().length > 120 ||
    (phone && (typeof phone !== "string" || !/^\+[1-9][0-9]{7,14}$/.test(phone.trim()))) ||
    typeof total !== "string" || !/^[1-9]\d{0,7}$/.test(total) || typeof code !== "string" ||
    (code && !discountCode(code)) || form.get("accept") !== "on") {
    return { error: "Check your details and accept the sandbox terms to continue." };
  }
  if (!await allowAccountAction("checkout", user?.id ?? email ?? "")) return { error: "Checkout is temporarily limited. Try again later." };
  const catalogue = await (user ? user.client.rpc("lms_checkout_catalogue") : serviceClient().rpc("lms_guest_catalogue")).eq("programme_id", programme).eq("price_id", price)
    .filter("cohort_id", cohort ? "eq" : "is", cohort || "null").maybeSingle();
  if (catalogue.error || !catalogue.data || !checkoutCurrencies().has(catalogue.data.currency)) {
    return { error: "This learning path or currency is no longer available." };
  }
  const parameters = {
    programme, price, learner: name.trim(), discount: discountCode(code) ?? "", expected_total: Number(total), accepted: true,
    ...(validUuid(cohort) ? { cohort } : {}), ...(typeof phone === "string" && phone.trim() ? { phone: phone.trim() } : {}),
  };
  const browser = user ? null : await guestBrowser(true);
  const { data, error } = user ? await user.client.rpc("lms_checkout_prepare", parameters)
    : await serviceClient().rpc("lms_guest_prepare", { ...parameters, email: email!, browser_digest: browser! });
  if (error || !data) return { error: error?.code === "23505" ? "You already have an enrolment for this learning path."
    : error?.code === "54000" ? "You have reached the checkout limit. Try again later."
      : "The Academy could not reserve this order. Review the current price and availability." };
  let destination: string;
  try {
    const order = await paymentOrder(data);
    if (!order || (user ? order.orders.student_id !== user.id : order.guest_digest !== browser)) return { error: "Order unavailable." };
    // An earlier attempt can return the existing order. Reconfirm its details before redirecting if its terms differ.
    if (order.orders.total_minor !== Number(total) || order.orders.currency !== catalogue.data.currency) {
      destination = `/payment-confirmation?reference=${order.orders.reference}`;
    } else {
      destination = await openStripeCheckout(order) ?? `/payment-confirmation?reference=${order.orders.reference}`;
    }
  } catch { return { error: "Stripe could not open Checkout. Try again to resume this order." }; }
  redirect(destination);
}

export async function manageCheckout(_state: FormResult, form: FormData): Promise<FormResult> {
  if (!paymentSetup()) return { error: "Stripe test checkout is awaiting configuration." };
  const user = await identity() ? await requireIdentity() : null;
  const reference = form.get("reference");
  const operation = form.get("operation");
  if (!validUuid(reference) || !["resume", "cancel", "reconcile", "email"].includes(String(operation))) {
    return { error: "Choose a valid checkout operation." };
  }
  const owned = user && await user.client.rpc("lms_checkout_status", { purchase_reference: reference }).maybeSingle();
  const guest = owned && owned.data ? null : await guestStatus(reference);
  const row = (owned && owned.data) || guest;
  if (!row) return { error: "Order unavailable." };
  let destination: string | null = null;
  try {
    const order = await paymentOrder(row.order_id);
    if (!order) return { error: "Order unavailable." };
    const admin = user && user.context.role_codes.some((role) => ["admin", "super_admin"].includes(role)) && user.context.aal2;
    if (operation === "reconcile" || operation === "email") {
      if (!admin || !user) return { error: "This operation requires an administrator." };
      if (operation === "email") {
        if (process.env.PAYMENT_TEST_EMAILS !== "true" || !process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
          return { error: "Sandbox email delivery is disabled or unconfigured." };
        }
        await deliverCheckoutEmail(order.order_id);
        return { notice: "The confirmation queue was checked. Eligible, due messages were sent for delivery." };
      }
      if (!order.stripe_session_id) return { error: "Stripe has not yet been linked to this order." };
      await reconcileStripe(order);
      const audit = await user.client.rpc("lms_checkout_admin", { operation: "reconcile_note", target: order.order_id, fields: {} });
      if (audit.error) return { error: "Stripe status refreshed, but staff audit confirmation is unavailable." };
      revalidatePath("/admin/payments");
      revalidatePath("/payment-confirmation");
      return { notice: "Stripe test status refreshed." };
    }
    if ((!guest && (!user || order.orders.student_id !== user.id)) || order.orders.status !== "open") return { error: "This order is no longer open." };
    if (operation === "resume") {
      destination = await openStripeCheckout(order);
      if (!destination) return { error: "This Stripe session has closed. Refresh the order status." };
    } else {
      if (!order.stripe_session_id || !isTestSession(order.stripe_session_id)) return { error: "Resume checkout first or ask the Academy for help." };
      const stripe = stripeTest();
      const session = await stripe.checkout.sessions.retrieve(order.stripe_session_id);
      if (session.livemode !== false || session.metadata?.savvy_order !== order.order_id) return { error: "Could not verify the Stripe session." };
      if (session.status === "open") {
        // Concurrent Stripe completion wins over cancellation. Reconcile the final provider state either way.
        try { await stripe.checkout.sessions.expire(session.id); }
        catch (error) { if (!(error instanceof Error && "statusCode" in error && error.statusCode === 400)) throw error; }
      }
      await reconcileStripe(order);
      destination = `/payment-confirmation?reference=${reference}`;
    }
  } catch { return { error: "Stripe did not confirm this operation. Try again shortly." }; }
  if (destination) redirect(destination);
  return { error: "Checkout is unavailable." };
}

export async function managePaymentPolicy(_state: FormResult, form: FormData): Promise<FormResult> {
  if (previewMode()) return { error: "Payment changes are unavailable in the design preview." };
  const user = await requireIdentity("admin");
  const operation = form.get("operation");
  const target = form.get("target");
  if (typeof operation !== "string" || !["discount", "access_policy", "reject", "cohort", "review", "revoke"].includes(operation)
    || !validUuid(target)) return { error: "Choose a valid order or offering." };
  const code = discountCode(String(form.get("code") ?? ""));
  const active = form.get("active") === "on";
  const percent = Number(form.get("percent"));
  const cohort = form.get("cohort");
  const policy = form.get("policy");
  if (operation === "discount" && (!code || !Number.isInteger(percent) || percent < 1 || percent > 95)) {
    return { error: "Enter a valid code and a percentage from 1 to 95." };
  }
  if (operation === "cohort" && !validUuid(cohort)) return { error: "Choose an available cohort." };
  const { error } = await user.client.rpc("lms_checkout_admin", { operation, target, fields: {
    code, active, percent: Number.isFinite(percent) ? percent : null, cohort: validUuid(cohort) ? cohort : null,
    policy: typeof policy === "string" ? policy : null,
  } });
  if (error) return { error: "This change was denied or the order is no longer eligible." };
  revalidatePath("/admin/payments");
  revalidatePath("/admin");
  revalidatePath("/payment-confirmation");
  return { notice: "Change saved." };
}
