import Link from "next/link";
import { BookOpen, Users, ShieldCheck } from "lucide-react";
import { serviceClient, sessionClient } from "@/features/auth/client";
import { ActionForm } from "@/components/auth-forms";
import { Button, Field, PageTitle, Panel, SectionTitle, Status } from "@/components/ui";
import { identity, requireIdentity } from "@/features/auth/identity";
import { authConfig } from "@/features/auth/config";
import { createCheckout } from "@/features/payments/actions";
import { checkoutTerms, discountCode } from "@/features/payments/policy";
import { checkoutCurrencies, paymentSetup } from "@/features/payments/stripe";
import { money, queryValue, timeFormatter, type Query } from "@/features/dashboard/format";
import { safeSupportUrl } from "@/features/dashboard/format";

export async function StripeCheckout({ query }: { query: Query }) {
  const user = await identity() ? await requireIdentity("student") : null;
  const setup = paymentSetup();
  const title = <PageTitle title="Programme checkout" eyebrow="SavvySphere Academy" description="Choose your learning path and review your test order." />;
  if (!authConfig()) return <Panel className="content-panel">{title}<p role="status">Stripe sandbox checkout is awaiting Academy configuration.</p></Panel>;
  const client = user?.client ?? await sessionClient();
  const catalogue = await client.rpc(user ? "lms_checkout_catalogue" : "lms_guest_catalogue").order("programme_title").order("course_title").order("starts_at");
  if (catalogue.error) throw new Error("Checkout catalogue could not be loaded");
  const currencies = checkoutCurrencies();
  const choices = (catalogue.data ?? []).filter((item) => currencies.has(item.currency)).sort((a, b) =>
    Number(b.currency === "GBP") - Number(a.currency === "GBP"));
  const selection = queryValue(query, "selection");
  const encode = (row: (typeof choices)[number]) => `${row.programme_id}.${row.price_id}.${row.cohort_id ?? ""}`;
  const choice = choices.find((item) => encode(item) === selection);
  const discount = queryValue(query, "discount").trim().slice(0, 32);
  const code = discountCode(discount);
  const date = timeFormatter("Europe/London");
  const quote = choice && (!discount || code) ? await client.rpc(user ? "lms_checkout_quote" : "lms_guest_quote", {
    programme: choice.programme_id, price: choice.price_id, discount: code ?? "", ...(choice.cohort_id ? { cohort: choice.cohort_id } : {}),
  }).maybeSingle() : null;
  const [profile, auth] = user ? await Promise.all([
    user.client.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    user.client.auth.getUser(),
  ]) : [null, null];
  const email = auth?.data.user?.email;
  // A read-only service call distinguishes a configured checkout from a
  // Preview with a missing, revoked or mismatched service credential.
  const serviceReady = setup && choice && quote?.data
    ? !(await serviceClient().rpc("lms_guest_paid_account", { target: "00000000-0000-0000-0000-000000000000" })).error
    : false;
  const terms = safeSupportUrl(process.env.ACADEMY_TERMS_URL ?? null);
  const privacy = safeSupportUrl(process.env.ACADEMY_PRIVACY_URL ?? null);
  return <>
    {title}
    {!user && <p>Already enrolled? <Link className="text-link" href="/sign-in?next=%2Fcheckout">Sign in to your Academy account</Link>.</p>}
    <div className="checkout-layout">
      <Panel className="content-panel">
        <SectionTitle title="Learning path" />
        {choices.length ? <form action="/checkout" method="get" className="settings-form">
          <fieldset className="checkout-paths">
            <legend>Choose how you want to learn</legend>
            {(["self_paced", "instructor_led"] as const).map((mode) => {
              const options = choices.filter((item) => item.delivery === mode);
              const Icon = mode === "self_paced" ? BookOpen : Users;
              return <div className="checkout-path" key={mode}>
                <Icon size={24} aria-hidden="true" />
                <h3>{mode === "self_paced" ? "Self-paced" : "Learn with a tutor"}</h3>
                <p>{mode === "self_paced" ? "Study independently on your own schedule." : "Join a cohort with scheduled sessions and tutor guidance."}</p>
                {options.length ? options.map((item) => <label className="checkout-path-option" key={encode(item)}>
                  <input type="radio" name="selection" value={encode(item)} defaultChecked={selection === encode(item)} required />
                  <span>{item.programme_title}<small>{item.course_title}{item.cohort_name ? ` · ${item.cohort_name}` : ""}</small></span>
                  <strong>{money(item.amount_minor, item.currency)}</strong>
                </label>) : <p>No places available for this path.</p>}
              </div>;
            })}
          </fieldset>
          <Field id="checkout-discount" name="discount" label="Discount code (optional)" defaultValue={discount} maxLength={32} autoComplete="off" />
          <Button type="submit" tone="secondary">Review order</Button>
        </form> : <p>No learning paths are currently available for test checkout.</p>}
        {selection && !choice && <p role="alert">This learning path is no longer available.</p>}
        {choice && <div className="content-flow"><h3>{choice.programme_title}</h3><p>{choice.summary}</p>
          <p>{choice.course_title} · {choice.cohort_name ?? "Self-paced"}</p>
          {choice.starts_at && <p>Starts {date.format(new Date(choice.starts_at))} (Europe/London)</p>}
          <p>{choice.manual_approval ? "The Academy reviews verified payments before granting access."
            : "Eligible enrolments are approved after Stripe verifies payment."}</p></div>}
      </Panel>
      <Panel className="content-panel checkout-summary">
        <SectionTitle title="Order summary"><ShieldCheck aria-hidden="true" size={20} /></SectionTitle>
        <Status tone="plum">Stripe sandbox · No real charge</Status>
        {!choice && <p>Select a learning path to review the price.</p>}
        {choice && (!quote?.data || quote.error) && <p role="alert">This discount could not be applied. Check the code or clear it and review again.</p>}
        {choice && quote?.data && (!user || email) && <>
          {quote.data.total_minor !== quote.data.subtotal_minor && <div className="totals">
            <span>Discount ({code})</span><strong>−{money(quote.data.subtotal_minor - quote.data.total_minor, choice.currency)}</strong></div>}
          <div className="totals"><span>Test payment total</span><strong>{money(quote.data.total_minor, choice.currency)} {choice.currency}</strong></div>
          {!serviceReady ? <p role="status">Stripe sandbox checkout is awaiting Academy configuration.</p> : <ActionForm action={createCheckout} label="Confirm and continue to Stripe">
            <input type="hidden" name="programme" value={choice.programme_id} />
            <input type="hidden" name="price" value={choice.price_id} />
            <input type="hidden" name="cohort" value={choice.cohort_id ?? ""} />
            <input type="hidden" name="discount" value={code ?? ""} />
            <input type="hidden" name="total" value={quote.data.total_minor} />
            <Field id="checkout-name" name="name" label="Full name" autoComplete="name" defaultValue={profile?.data?.display_name ?? ""} required maxLength={120} />
            {user ? <Field id="checkout-email" type="email" label="Verified account email" value={email} readOnly />
              : <Field id="checkout-email" name="email" type="email" autoComplete="email" label="Email for your Academy invitation" required maxLength={254} />}
            <Field id="checkout-whatsapp" name="whatsapp" type="tel" label="WhatsApp number (optional)" autoComplete="tel"
              placeholder="+447700900000" hint="Use international format, including the plus sign." maxLength={16} />
            <details className="checkout-terms"><summary>Sandbox terms and data use</summary>
              <p>Use only Stripe test payment details. Your email, name and optional WhatsApp number are recorded for the test order. Stripe hosts card entry. Access depends on verified payment and the selected approval mode.</p>
              <small>Version {checkoutTerms}</small>
            </details>
            {(terms || privacy) && <p className="account-links">
              {terms && <Link className="text-link" href={terms}>Academy terms</Link>}
              {privacy && <Link className="text-link" href={privacy}>Privacy policy</Link>}
            </p>}
            <label className="checkbox-row"><input type="checkbox" name="accept" required /> I accept the sandbox terms and applicable Academy policies.</label>
          </ActionForm>}
        </>}
        {choice && quote?.data && user && !email && <p role="alert">Your verified email could not be loaded. Sign in again before checking out.</p>}
      </Panel>
    </div>
  </>;
}
