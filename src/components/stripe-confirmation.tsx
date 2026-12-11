import { whatsAppConfig } from "@/features/communications/support";
import { formatPaymentMessage, whatsappContact } from "@/features/communications/whatsapp";
import { ReceiptText } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { identity, requireIdentity } from "@/features/auth/identity";
import { guestStatus } from "@/features/payments/guest";
import { validUuid } from "@/features/auth/policy";
import { manageCheckout } from "@/features/payments/actions";
import { stripeReceiptUrl, whatsappLink } from "@/features/payments/policy";
import { paymentSetup } from "@/features/payments/stripe";
import { label, money, queryValue, type Query } from "@/features/dashboard/format";
import { ActionForm } from "@/components/auth-forms";
import { ButtonLink, PageTitle, Panel, Status } from "@/components/ui";

export async function StripeConfirmation({ query }: { query: Query }) {
  const reference = queryValue(query, "reference");
  if (!reference) return <Panel className="confirmation"><PageTitle title="Payment status" description="Select a programme or open an order from your payment history." />
    <ButtonLink href="/checkout">Browse programmes</ButtonLink></Panel>;
  if (!validUuid(reference)) notFound();
  const guest = await guestStatus(reference);
  if (!guest && !(await identity())) redirect(`/sign-in?next=${encodeURIComponent(`/payment-confirmation?reference=${reference}`)}`);
  const own = guest ? null : await (await requireIdentity("student")).client.rpc("lms_checkout_status", { purchase_reference: reference }).maybeSingle();
  if (own?.error) throw new Error("The payment could not be loaded");
  const data = guest ?? own?.data;
  if (!data) notFound();
  const paid = data.checkout_state === "paid";
  const completed = ["paid", "partially_refunded", "refunded", "disputed", "dispute_lost"].includes(data.checkout_state);
  const checkoutClosed = completed || data.checkout_state === "expired";
  const state = {
    creating: "Checkout is being prepared", open: "Awaiting Stripe confirmation", processing: "Payment processing",
    failed: "Payment attempt failed", expired: "Checkout cancelled or expired", paid: "Test payment verified",
    partially_refunded: "Partially refunded", refunded: "Refunded", disputed: "Disputed", dispute_lost: "Dispute lost",
  }[data.checkout_state] ?? "Payment awaiting review";
  const enrolment = data.entitlement_status === "active" ? "Active"
    : data.enrolment_status === "approved" && data.entitlement_status ? label(data.entitlement_status)
      : data.enrolment_status === "pending" ? "Awaiting Academy approval"
        : data.enrolment_status === "rejected" ? "Rejected" : "Awaiting enrolment";
  const support = paid ? await whatsAppConfig() : null;
  const number = support?.number ?? process.env.SUPPORT_WHATSAPP_NUMBER;
  const whatsapp = paid ? support?.payment
    ? whatsappContact(number, formatPaymentMessage(support.payment, data.learner, data.programme, data.reference))
    : whatsappLink(number, data.learner, data.programme, data.reference) : null;
  const receipt = completed ? stripeReceiptUrl(data.receipt_url) : null;
  const returned = queryValue(query, "return") === "cancelled" && !checkoutClosed;
  return <Panel className="confirmation">
    <span className="tile-icon"><ReceiptText size={26} aria-hidden="true" /></span>
    <PageTitle title={paid ? "Payment confirmed" : "Payment status"} eyebrow="Stripe sandbox" description={state} />
    {returned && <p className="inline-notice">You returned from Checkout. You can resume or cancel the open session below.</p>}
    <dl className="confirmation-status">
      <div><dt>Programme</dt><dd>{data.programme}{data.cohort ? ` · ${data.cohort}` : ""}</dd></div>
      <div><dt>{completed ? "Test amount paid" : "Test order total"}</dt><dd>{money(data.total_minor, data.currency)} {data.currency}</dd></div>
      {!!data.refunded_minor && <div><dt>Refunded</dt><dd>{money(data.refunded_minor, data.currency)}</dd></div>}
      <div><dt>Payment reference</dt><dd className="break-anywhere">{data.reference}</dd></div>
      <div><dt>Registered email</dt><dd className="break-anywhere">{data.email}</dd></div>
      <div><dt>Enrolment status</dt><dd><Status tone={data.entitlement_status === "active" ? "positive" : "plum"}>{enrolment}</Status></dd></div>
    </dl>
    {data.review_required ? <p>The Academy will review this order and advise on next steps.</p>
      : paid ? <p>{data.entitlement_status === "active" ? guest ? "Your enrolment is approved. An Academy administrator will contact you at the registered email address with your next step." : "Your learning workspace is ready." : "The Academy will email you after reviewing your enrolment."}</p>
        : <p>{checkoutClosed ? "You can choose a new learning path to start again." : "Refresh this page for the latest verified Stripe status."}</p>}
    <div className="actions-row">
      {whatsapp && <a className="button button--primary" href={whatsapp} target="_blank" rel="noopener noreferrer">Continue on WhatsApp</a>}
      {receipt && <a className="button button--secondary" href={receipt} target="_blank" rel="noopener noreferrer">View test receipt</a>}
      {!guest && <ButtonLink href="/student" tone={whatsapp ? "secondary" : "primary"}>Return to workspace</ButtonLink>}
      {!checkoutClosed && <ButtonLink href={`/payment-confirmation?reference=${reference}`} tone="secondary">Refresh status</ButtonLink>}
      {checkoutClosed && !completed && <ButtonLink href="/checkout" tone="secondary">Start again</ButtonLink>}
    </div>
    {!checkoutClosed && data.checkout_state !== "processing" && paymentSetup() && <div className="actions-row">
      <ActionForm action={manageCheckout} label="Resume Stripe Checkout"><input type="hidden" name="reference" value={reference} />
        <input type="hidden" name="operation" value="resume" /></ActionForm>
      {data.checkout_state !== "creating" && <details className="checkout-terms"><summary>Cancel checkout</summary>
        <ActionForm action={manageCheckout} label="Confirm cancellation"><input type="hidden" name="reference" value={reference} />
          <input type="hidden" name="operation" value="cancel" /></ActionForm>
      </details>}
    </div>}
  </Panel>;
}
