import { learningWhatsApp } from "@/features/communications/support";
import Link from "next/link";
import { BookOpen, Users, ShieldCheck, CircleCheck, CircleX, CreditCard } from "lucide-react";
import { serviceClient, sessionClient } from "@/features/auth/client";
import { ActionForm } from "@/components/auth-forms";
import { Button, Field, PageTitle, Panel, SectionTitle, Status } from "@/components/ui";
import { identity, requireIdentity } from "@/features/auth/identity";
import { authConfig } from "@/features/auth/config";
import { createCheckout } from "@/features/payments/actions";
import { checkoutTerms, discountCode } from "@/features/payments/policy";
import { checkoutCurrencies, checkoutServiceIssue, paymentConfigurationChecks, paymentSetup, stripeSandboxConnected, type CheckoutServiceIssue } from "@/features/payments/stripe";
import { money, queryValue, timeFormatter, type Query } from "@/features/dashboard/format";
import { safeSupportUrl } from "@/features/dashboard/format";

function CheckoutWorkflow() {
  return <Panel className="content-panel checkout-flow">
    <SectionTitle title="What happens next" />
    <ol className="checkout-steps">
      <li><span>1</span><div><strong>Choose your learning path</strong><small>Prices and cohort availability come from the Academy catalogue.</small></div></li>
      <li><span>2</span><div><strong>Pay securely with Stripe</strong><small>Card details are entered on Stripe Checkout. The LMS never receives or stores them.</small></div></li>
      <li><span>3</span><div><strong>Wait for payment verification</strong><small>A signed Stripe event confirms payment. Returning to this page alone never grants course access.</small></div></li>
      <li><span>4</span><div><strong>Set up or use your Academy account</strong><small>New learners get a secure invitation after payment and approval. Existing learners keep using their current sign-in.</small></div></li>
    </ol>
  </Panel>;
}

export async function StripeCheckout({ query }: { query: Query }) {
  const user = await identity() ? await requireIdentity("student") : null;
  const setup = paymentSetup();
  const title = <PageTitle title="Programme checkout" eyebrow="SavvySphere Academy" description="Choose your learning path, confirm the server-calculated price, then pay through Stripe’s secure sandbox. Your Academy account and course access follow verified payment." />;
  if (!authConfig()) return <>{title}<CheckoutWorkflow /><Panel className="content-panel">
    <SectionTitle title="Programme selection" />
    <p role="status">Learning paths will appear here when the Academy catalogue is connected. Checkout stays closed until the isolated database and Stripe sandbox are ready.</p>
  </Panel></>;
  const client = user?.client ?? await sessionClient();
  const catalogue = await client.rpc(user ? "lms_checkout_catalogue" : "lms_guest_catalogue").order("programme_title").order("course_title").order("starts_at");
  if (catalogue.error) throw new Error("Checkout catalogue could not be loaded");
  const currencies = checkoutCurrencies();
  const choices = (catalogue.data ?? []).filter((item) => currencies.has(item.currency)).sort((a, b) =>
    Number(b.currency === "GBP") - Number(a.currency === "GBP"));
  const selection = queryValue(query, "selection");
  const encode = (row: (typeof choices)[number]) => `${row.programme_id}.${row.price_id}.${row.cohort_id ?? ""}`;
  const choice = choices.find((item) => encode(item) === selection);
  const support = await learningWhatsApp(choice?.programme_id);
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
  const configuration = paymentConfigurationChecks();
  const configReady = (key: string) => !!configuration.find((item) => item.key === key)?.ready;
  const stripeKeyConfigured = configReady("stripe-key") && configReady("sandbox");
  const databaseBindingReady = configReady("database");
  const webhookConfigured = !!configuration.find((item) => item.key === "webhook")?.ready;
  // Exercise both the isolated database service credential and Stripe's
  // sandbox API before presenting an actionable checkout button.
  let serviceIssue: CheckoutServiceIssue = databaseBindingReady ? "unavailable" : "not_configured";
  let stripeConnected = false;
  if (choice && quote?.data) {
    try {
      const { error } = await serviceClient().rpc("lms_guest_paid_account", { target: "00000000-0000-0000-0000-000000000000" });
      serviceIssue = checkoutServiceIssue(error);
    } catch { serviceIssue = "unavailable"; }
    stripeConnected = await stripeSandboxConnected();
  }
  const serviceReady = serviceIssue === "connected";
  const serviceStatus = {
    not_configured: "Database setup needed",
    key_rejected: "Server key rejected",
    migration_needed: "Checkout migration needed",
    permission_denied: "Service permission missing",
    unavailable: "Not responding",
    connected: "Connected",
  }[serviceIssue];
  const serviceGuidance = {
    not_configured: "The development Preview needs its isolated Supabase URL and server secret before checkout can open.",
    key_rejected: "The Preview server secret was rejected. Check that SUPABASE_SECRET_KEY belongs to the SavvySphere Academy Supabase project, then redeploy this Preview.",
    migration_needed: "The guest checkout migration is missing from the connected Supabase database. Apply the development migrations, then reload this page.",
    permission_denied: "The checkout service role is missing its required database grant. Apply the guest checkout migration to the connected database.",
    unavailable: "The checkout service could not reach Supabase. Check the server secret and Supabase project URL in this Preview environment, then reload.",
    connected: "",
  }[serviceIssue];
  const checkoutReady = !!setup && serviceReady && stripeConnected;
  const terms = safeSupportUrl(process.env.ACADEMY_TERMS_URL ?? null);
  const privacy = safeSupportUrl(process.env.ACADEMY_PRIVACY_URL ?? null);
  return <>
    {title}
    {support && <p><a className="text-link" href={support} target="_blank" rel="noopener noreferrer">Ask about this training on WhatsApp</a></p>}
    <CheckoutWorkflow />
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
          <p>{choice.manual_approval ? "After Stripe verifies payment, this tutor-led enrolment waits for Academy approval. The secure invitation follows approval."
            : "After Stripe verifies payment, this self-paced enrolment is automatically approved. An Academy administrator will send your secure invitation."}</p></div>}
      </Panel>
      <Panel className="content-panel checkout-summary">
        <SectionTitle title="Order summary"><ShieldCheck aria-hidden="true" size={20} /></SectionTitle>
        <Status tone="plum"><CreditCard size={14} aria-hidden="true" /> Stripe sandbox · No real charge</Status>
        {!choice && <p>Select a learning path to review the price.</p>}
        {choice && (!quote?.data || quote.error) && <p role="alert">This discount could not be applied. Check the code or clear it and review again.</p>}
        {choice && quote?.data && (!user || email) && <>
          {quote.data.total_minor !== quote.data.subtotal_minor && <div className="totals">
            <span>Discount ({code})</span><strong>−{money(quote.data.subtotal_minor - quote.data.total_minor, choice.currency)}</strong></div>}
          <div className="totals"><span>Test payment total</span><strong>{money(quote.data.total_minor, choice.currency)} {choice.currency}</strong></div>
          <section className="payment-readiness" aria-labelledby="payment-readiness-title">
            <h3 id="payment-readiness-title">Payment connection</h3>
            <ul>
              <li>{stripeConnected ? <CircleCheck aria-hidden="true" /> : <CircleX aria-hidden="true" />}<span>Stripe sandbox API</span><strong>{stripeConnected ? "Connected" : stripeKeyConfigured ? "Not responding" : "Test key needed"}</strong></li>
              <li>{serviceReady ? <CircleCheck aria-hidden="true" /> : <CircleX aria-hidden="true" />}<span>Academy order and account service</span><strong>{serviceStatus}</strong></li>
              <li>{webhookConfigured ? <CircleCheck aria-hidden="true" /> : <CircleX aria-hidden="true" />}<span>Stripe payment verification</span><strong>{webhookConfigured ? "Signing secret configured" : "Signing secret needed"}</strong></li>
              {(!configReady("origin") || !configReady("sandbox")) && <li><CircleX aria-hidden="true" /><span>Test-only return settings</span><strong>Setup needed</strong></li>}
            </ul>
            {!checkoutReady && <p role="status">Checkout is paused until the sandbox connections are ready. No payment or account access will be created yet.</p>}
            {!serviceReady && <p role="status" className="checkout-guidance">{serviceGuidance}</p>}
            {checkoutReady && <p role="status">Sandbox connections are ready. Stripe verifies each test payment before the Academy can grant course access. Tutor-led enrolments also require Academy approval.</p>}
          </section>
          <ActionForm action={createCheckout} label={checkoutReady ? "Confirm and continue to Stripe" : "Checkout setup incomplete"} disabled={!checkoutReady}>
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
          </ActionForm>
        </>}
        {choice && quote?.data && user && !email && <p role="alert">Your verified email could not be loaded. Sign in again before checking out.</p>}
      </Panel>
    </div>
  </>;
}
