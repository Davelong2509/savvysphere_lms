import Link from "next/link";
import { ArrowLeft, CircleDollarSign, Download, IdCard, Percent, ShieldCheck } from "lucide-react";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/auth-forms";
import { DashboardPanel, DashboardStatus, Pagination } from "@/components/dashboard";
import { EditorDetails } from "@/components/curriculum-form";
import { Button, ButtonLink, DataTable, Field, PageTitle } from "@/components/ui";
import { approveOrResend } from "@/features/auth/admin";
import { previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";
import { validUuid } from "@/features/auth/policy";
import { label, money, pageNumber, queryValue, timeFormatter, type Query } from "@/features/dashboard/format";
import { manageCheckout, managePaymentPolicy } from "@/features/payments/actions";
import { paymentSetup } from "@/features/payments/stripe";

const states = ["creating","open","processing","failed","expired","paid","partially_refunded","refunded","disputed","dispute_lost"];

export default async function PaymentAdminPage({ searchParams }: { searchParams: Promise<Query> }) {
  if (previewMode()) notFound();
  const user = await requireIdentity("admin");
  const query = await searchParams;
  const reference = queryValue(query, "reference");
  const search = queryValue(query, "q").trim().slice(0, 120);
  const filter = queryValue(query, "status");
  const status = states.includes(filter) ? filter : "";
  const sort = queryValue(query, "sort") === "name" ? "name" : "";
  const page = pageNumber(queryValue(query, "page"));
  const setup = paymentSetup();
  const superAdmin = user.context.role_codes.includes("super_admin");
  const [orders, totals, selected, discounts, offerings, policy] = await Promise.all([
    user.client.rpc("lms_checkout_admin_list", { needle: search, filter_state: status, page_index: page, alphabet: !!sort }),
    user.client.rpc("lms_checkout_totals"),
    validUuid(reference) ? user.client.rpc("lms_checkout_status", { purchase_reference: reference }).maybeSingle() : null,
    user.client.rpc("lms_checkout_discounts_admin"),
    user.client.from("offerings").select("id,mode,course_id").eq("status", "published").limit(100),
    superAdmin ? user.client.from("platform_settings").select("value").eq("key", "billing_access_policy").maybeSingle() : null,
  ]);
  if ([orders, totals, selected, discounts, offerings, policy].some((entry) => entry?.error)) throw new Error("Payment records unavailable");
  if (reference && !selected?.data) notFound();
  const order = selected?.data;
  const courseIds = [...new Set((offerings.data ?? []).map((entry) => entry.course_id))];
  const [cohorts, courses] = await Promise.all([
    order && order.mode === "instructor_led" && order.enrolment_status === "pending"
      ? user.client.from("cohorts").select("id,name").eq("offering_id", order.offering_id).eq("status", "published").order("name") : null,
    courseIds.length ? user.client.from("courses").select("id,title").in("id", courseIds) : null,
  ]);
  if (cohorts?.error || courses?.error) throw new Error("Payment settings unavailable");
  const courseNames = new Map(courses?.data?.map((item) => [item.id, item.title]));
  const hrefFor = (next: number) => `/admin/payments?${new URLSearchParams({ q: search, status, sort, page: String(next) })}`;
  const date = timeFormatter("UTC");
  const actionFields = (operation: string) => <><input type="hidden" name="operation" value={operation} />
    <input type="hidden" name="target" value={order?.order_id ?? ""} /></>;
  const paymentFields = (operation: string) => <><input type="hidden" name="operation" value={operation} />
    <input type="hidden" name="reference" value={reference} /></>;
  return <div className="dashboard-live content-flow">
    <PageTitle eyebrow="Operations workspace" title="Stripe sandbox orders" description="Review test payment, refund and enrolment status.">
      <ButtonLink href="/admin?section=payments" tone="secondary"><ArrowLeft aria-hidden="true" size={17} /> Administration</ButtonLink>
    </PageTitle>
    <DashboardPanel icon={CircleDollarSign} title="Sandbox revenue" action={<a className="text-link dashboard-icon-link" href="/api/reports/checkout">
      <Download size={16} aria-hidden="true" /> Aggregate CSV</a>}>
      <p className="muted">Net is captured payments less confirmed refunds, before fees. Open or lost disputes require reconciliation before a net figure is available.</p>
      <DataTable caption="Sandbox revenue by currency" columns={["Currency","Gross","Refunded","Net of refunds","Open or lost disputes"]}
        rows={(totals.data ?? []).map((item) => ({ key: item.currency, cells: [
          item.currency,money(item.gross_minor,item.currency),money(item.refunded_minor,item.currency),
          item.disputes ? "Awaiting reconciliation" : money(item.net_minor,item.currency),item.disputes,
        ] }))} />
    </DashboardPanel>
    {order && <DashboardPanel title="Order details" icon={IdCard}>
      <dl className="confirmation-status"><div><dt>Reference</dt><dd className="break-anywhere">{order.reference}</dd></div>
        <div><dt>Programme</dt><dd>{order.programme} · {order.course}{order.cohort ? ` · ${order.cohort}` : ""}</dd></div>
        <div><dt>Learner</dt><dd>{order.learner} · {order.email}</dd></div>
        <div><dt>Stripe status</dt><dd><DashboardStatus value={order.checkout_state} /> {order.dispute_status && `· ${label(order.dispute_status)}`}</dd></div>
        <div><dt>Amount / refunded</dt><dd>{money(order.total_minor,order.currency)} / {money(order.refunded_minor,order.currency)}</dd></div>
        <div><dt>Enrolment / access</dt><dd>{order.enrolment_status ? label(order.enrolment_status) : "Awaiting enrolment"}
          {order.entitlement_status && ` · ${label(order.entitlement_status)}`}</dd></div></dl>
      {order.review_required && <p role="status">This order requires an access review.</p>}
      <div className="dashboard-panels">
        {setup && order.checkout_state !== "creating" && <EditorDetails title="Stripe reconciliation">
          <ActionForm action={manageCheckout} label="Refresh from Stripe test mode">{paymentFields("reconcile")}</ActionForm>
        </EditorDetails>}
        {order.checkout_state === "paid" && order.enrolment_status === "approved" && process.env.PAYMENT_TEST_EMAILS === "true" &&
          <EditorDetails title="Manual confirmation email">
            <ActionForm action={manageCheckout} label="Send queued confirmation">{paymentFields("email")}</ActionForm>
          </EditorDetails>}
        {order.checkout_state === "paid" && order.enrolment_id && process.env.SUPABASE_SECRET_KEY &&
          (order.enrolment_status === "pending" || order.entitlement_status === "active") &&
          <EditorDetails title={order.enrolment_status === "pending" ? "Approve enrolment" : "Onboarding for personal email"}>
            <ActionForm action={approveOrResend} label={order.enrolment_status === "pending" ? "Approve enrolment only" : "Generate secure onboarding link"}>
              <input type="hidden" name="enrolment" value={order.enrolment_id} />
              <input type="hidden" name="intent" value={order.enrolment_status === "pending" ? "approve_manual" : "issue_manual"} />
            </ActionForm>
          </EditorDetails>}
        {order.enrolment_status === "pending" && <EditorDetails title="Reject pending enrolment">
          <p>Rejecting enrolment leaves the Stripe payment record intact. Review refunds in the Stripe sandbox.</p>
          <ActionForm action={managePaymentPolicy} label="Confirm rejection">{actionFields("reject")}</ActionForm>
        </EditorDetails>}
        {!!cohorts?.data?.length && <EditorDetails title="Assign a cohort">
          <ActionForm action={managePaymentPolicy} label="Save cohort">{actionFields("cohort")}
            <div className="field"><label htmlFor="payment-cohort">Cohort</label><select id="payment-cohort" name="cohort" required>
              <option value="">Choose a cohort</option>{cohorts.data.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></div>
          </ActionForm>
        </EditorDetails>}
        {order.review_required && order.entitlement_status === "suspended" && order.checkout_state === "paid" &&
          <EditorDetails title="Restore reviewed access"><ActionForm action={managePaymentPolicy} label="Restore access">
            {actionFields("review")}</ActionForm></EditorDetails>}
        {order.review_required && order.enrolment_id && order.entitlement_status !== "revoked" &&
          <EditorDetails title="Revoke access"><ActionForm action={managePaymentPolicy} label="Confirm revocation">
            {actionFields("revoke")}</ActionForm></EditorDetails>}
      </div>
    </DashboardPanel>}
    <DashboardPanel title="Orders" icon={CircleDollarSign}>
      <form method="get" action="/admin/payments" className="dashboard-filter">
        <Field id="payment-search" name="q" label="Payment reference or programme" type="search" maxLength={120} defaultValue={search} />
        <div className="field"><label htmlFor="payment-state">Status</label>
          <select id="payment-state" name="status" defaultValue={status}><option value="">All statuses</option>
            {states.map((item) => <option key={item} value={item}>{label(item)}</option>)}</select>
        </div>
        <div className="field"><label htmlFor="payment-sort">Sort by</label>
          <select id="payment-sort" name="sort" defaultValue={sort}><option value="">Most recent</option><option value="name">Programme</option></select>
        </div>
        <Button type="submit">Apply</Button>
      </form>
      <DataTable caption="Sandbox orders" columns={["Reference","Programme","Status","Total","Created (UTC)","Actions"]}
        rows={(orders.data ?? []).filter((item) => item.reference).map((item) => ({ key: item.reference, cells: [
          item.reference,item.programme,<DashboardStatus key="state" value={item.checkout_state} />,
          money(item.total_minor,item.currency),date.format(new Date(item.created_at)),
          <Link key="view" className="text-link" href={`${hrefFor(page)}&reference=${item.reference}`}>Review order</Link>,
        ] }))} />
      <Pagination page={page} total={orders.data?.[0]?.total ?? 0} href={hrefFor} />
    </DashboardPanel>
    <div className="dashboard-panels">
      <DashboardPanel title="Discount codes" icon={Percent}>
        {(offerings.data ?? []).length ? <ActionForm action={managePaymentPolicy} label="Save discount code">
          <input type="hidden" name="operation" value="discount" />
          <div className="field"><label htmlFor="discount-offering">Offering</label><select id="discount-offering" name="target" required>
            <option value="">Choose an offering</option>{offerings.data?.map((item) => <option value={item.id} key={item.id}>
              {courseNames.get(item.course_id) ?? "Course"} · {label(item.mode)}</option>)}
          </select></div>
          <Field id="discount-code" name="code" label="Code" required minLength={3} maxLength={32} />
          <Field id="discount-percent" name="percent" type="number" label="Percent off" required min={1} max={95} />
          <label className="checkbox-row"><input name="active" type="checkbox" defaultChecked /> Code active</label>
        </ActionForm> : <p>Publish an offering before configuring discounts.</p>}
        <DataTable caption="Configured discount codes" columns={["Code","Offering","Discount","Status"]} rows={(discounts.data ?? []).map((item) =>
          ({ key: item.code, cells: [item.code,courseNames.get(offerings.data?.find((entry) => entry.id === item.offering_id)?.course_id ?? "") ?? "Offering",
            `${item.percent_off}%`, item.active ? "Active" : "Inactive"] }))} />
      </DashboardPanel>
      {superAdmin && <DashboardPanel title="Refund and dispute access policy" icon={ShieldCheck}>
        <p>Partial refunds always go to review. For full refunds and disputes, choose a temporary suspension or revocation.</p>
        <ActionForm action={managePaymentPolicy} label="Save access policy">
          <input type="hidden" name="operation" value="access_policy" /><input type="hidden" name="target" value={user.id} />
          <div className="field"><label htmlFor="billing-policy">Access handling</label>
            <select id="billing-policy" name="policy" defaultValue={policy?.data?.value === "revoke" ? "revoke" : "review"}>
              <option value="review">Suspend and review</option><option value="revoke">Revoke access</option>
            </select></div>
        </ActionForm>
      </DashboardPanel>}
    </div>
  </div>;
}
