import { requestApprovalEmail } from "@/features/communications/actions";
import Link from "next/link";
import {
  Activity, BookOpen, BookOpenCheck, ChartNoAxesCombined, CircleDollarSign, ClipboardList,
  Download, Files, GraduationCap, LayoutDashboard, ListChecks, Settings2, ShieldCheck, UsersRound, Video, Award,
} from "lucide-react";
import { approveOrResend } from "@/features/auth/admin";
import { requireIdentity } from "@/features/auth/identity";
import { manageCertificate, updateSupport } from "@/features/dashboard/actions";
import { label, money, pageNumber, queryValue, timeFormatter, type Query } from "@/features/dashboard/format";
import type { Database } from "@/lib/database.types";
import { ActionForm } from "./auth-forms";
import { DashboardEmpty, DashboardPanel, DashboardStatus, Pagination } from "./dashboard";
import { EditorDetails } from "./curriculum-form";
import { MemberAdmin } from "./member-admin";
import { Button, ButtonLink, DataTable, Field, PageTitle, Panel, Progress } from "./ui";

const publication = ["draft", "published", "archived"];
const sections = [
  { id: "overview", name: "Overview", icon: LayoutDashboard, states: [] },
  { id: "programmes", name: "Programmes", icon: BookOpen, states: publication },
  { id: "students", name: "Students", icon: UsersRound, states: ["active", "suspended"] },
  { id: "instructors", name: "Instructors", icon: GraduationCap, states: ["active", "suspended"] },
  { id: "enrolments", name: "Enrolments", icon: ListChecks, states: ["active", "pending", "approved", "rejected", "withdrawn"] },
  { id: "payments", name: "Payments", icon: CircleDollarSign, states: ["pending", "processing", "succeeded", "failed", "refunded", "disputed"] },
  { id: "cohorts", name: "Cohorts", icon: UsersRound, states: publication },
  { id: "performance", name: "Course performance", icon: Activity, states: publication },
  { id: "assessments", name: "Assessments", icon: BookOpenCheck, states: publication },
  { id: "assignments", name: "Assignments", icon: ClipboardList, states: publication },
  { id: "videos", name: "Video library", icon: Video, states: publication },
  { id: "resources", name: "Resource library", icon: Files, states: publication },
  { id: "certificates", name: "Certificates", icon: Award, states: ["issued", "revoked"] },
  { id: "settings", name: "Settings", icon: Settings2, states: ["configured"], privileged: true },
  { id: "audit", name: "Audit log", icon: ShieldCheck, states: ["recorded"], privileged: true },
  { id: "accounts", name: "Account actions", icon: ShieldCheck, states: [] },
] as const;

type Revenue = Database["public"]["Functions"]["lms_dashboard_revenue"]["Returns"];

function RevenueChart({ rows }: { rows: Revenue }) {
  const currencies = [...new Set(rows.map((row) => row.currency))];
  const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
  return <DashboardPanel title="Recorded payment revenue" icon={ChartNoAxesCombined}
    action={<a href="/api/reports/revenue" className="text-link dashboard-icon-link"><Download aria-hidden="true" size={17} /> CSV</a>}>
    <p className="muted">Successful payments by settlement month (UTC), covering the current month and previous 11 months. Amounts are grouped by currency.</p>
    {currencies.length ? currencies.map((currency) => {
      const series = rows.filter((row) => row.currency === currency);
      const peak = series.reduce((max, row) => BigInt(row.amount_minor) > max ? BigInt(row.amount_minor) : max, 0n);
      return <section key={currency} className="dashboard-chart" aria-label={`Revenue in ${currency}`}>
        <h3>{currency}</h3>
        <ul>{series.map((row) => {
          const month = monthLabel.format(new Date(row.month));
          const amount = money(row.amount_minor, row.currency);
          return <li key={row.month}><span>{month}</span><Progress value={peak ? Number(BigInt(row.amount_minor) * 100n / peak) : 0}
            label={`${month}: ${amount}, scaled to the largest month in ${currency}`} />
            <strong>{amount}</strong><small>{row.payments} {row.payments === 1 ? "payment" : "payments"}</small></li>;
        })}</ul>
      </section>;
    }) : <DashboardEmpty>No successful payments in this period</DashboardEmpty>}
  </DashboardPanel>;
}

export async function AdminDashboard({ query }: { query: Query }) {
  const { client, context } = await requireIdentity("admin");
  const hasSettings = context.role_codes.includes("super_admin");
  const tabs = sections.filter((section) => !("privileged" in section) || hasSettings);
  const tab = tabs.find((item) => item.id === queryValue(query, "section")) ?? tabs[0];
  const nav = <nav className="dashboard-tabs" aria-label="Administration sections">{tabs.map(({ id, name, icon: Icon }) =>
    <Link key={id} href={id === "overview" ? "/admin" : `/admin?section=${id}`} aria-current={tab.id === id ? "page" : undefined}>
      <Icon size={16} aria-hidden="true" />{name}</Link>)}</nav>;
  const header = <><PageTitle eyebrow="Operations workspace" title={tab.id === "overview" ? "Administration portal" : tab.name} description={tab.id === "overview" ? "Enrolments, academic activity and Academy operations." : undefined}>
    <div className="page-actions"><ButtonLink href="/admin/communications" tone="secondary">Communications</ButtonLink>{hasSettings && <ButtonLink href="/admin/privacy" tone="secondary">Privacy requests</ButtonLink>}<ButtonLink href="/curriculum" tone="secondary">Curriculum editor</ButtonLink></div></PageTitle>{nav}</>;
  if (tab.id === "accounts") return <div className="dashboard-live content-flow">{header}<MemberAdmin embedded account={queryValue(query, "account")} /></div>;

  if (tab.id === "overview") {
    const [summary, revenue, pending] = await Promise.all([client.rpc("lms_dashboard_summary").single(), client.rpc("lms_dashboard_revenue"),client.rpc("lms_dashboard_list",{area:"enrolments",needle:"",state:"pending",alphabetical:false,page_number:1})]);
    if (summary.error || revenue.error || pending.error) throw new Error("Administration reporting unavailable");
    const metrics = [
      { icon: UsersRound, name: "Registered students", value: summary.data.students, href: "/admin?section=students" },
      { icon: BookOpenCheck, name: "Active enrolments", value: summary.data.active_enrolments, href: "/admin?section=enrolments&status=active" },
      { icon: ListChecks, name: "Awaiting approval", value: summary.data.pending_enrolments, href: "/admin?section=enrolments&status=pending" },
    ];
    return <div className="dashboard-live content-flow">{header}
      <div className="dashboard-metrics">{metrics.map(({ icon: Icon, name, value, href }) => <Link key={name} href={href} className="panel dashboard-metric">
        <Icon size={20} aria-hidden="true" /><span>{name}</span><strong>{value.toLocaleString("en-GB")}</strong>
      </Link>)}</div>
      <DashboardPanel title="Pending enrolment approvals" icon={ListChecks} action={<Link className="text-link" href="/admin?section=enrolments&status=pending">Review queue</Link>}>
        <DataTable caption="Pending enrolments" columns={["Learner / programme","Status","Action"]} rows={(pending.data ?? []).filter(item=>item.id).slice(0,5).map(item=>({key:item.id,cells:[item.label,<DashboardStatus value={item.status} key="status"/>,<Link className="text-link" key="action" href="/admin?section=enrolments&status=pending">Review</Link>]}))}/>
      </DashboardPanel>
      <RevenueChart rows={revenue.data ?? []} />
    </div>;
  }

  const term = queryValue(query, "q").trim().slice(0, 120);
  const requestedStatus = queryValue(query, "status");
  const status = (tab.states as readonly string[]).includes(requestedStatus) ? requestedStatus : "";
  const sort = queryValue(query, "sort") === "name" ? "name" : "recent";
  const page = pageNumber(queryValue(query, "page"));
  const results = await client.rpc("lms_dashboard_list", {
    area: tab.id, needle: term, state: status, alphabetical: sort === "name", page_number: page,
  });
  if (results.error) throw new Error("Administration records unavailable");
  const rows = (results.data ?? []).filter((item) => item.id);
  const lessonIds = ["assessments", "assignments", "videos", "resources"].includes(tab.id)
    ? [...new Set(rows.map((row) => tab.id === "resources" ? row.detail : row.id))] : [];
  const [lessonMap, cohortMap, support] = await Promise.all([
    lessonIds.length ? client.from("lessons").select("id,title,course_id").in("id", lessonIds) : { data: [], error: null },
    tab.id === "cohorts" && rows.length ? client.from("cohorts").select("id,course_id").in("id", rows.map((row) => row.id)) : { data: [], error: null },
    tab.id === "settings" ? client.rpc("lms_dashboard_support_url") : { data: null, error: null },
  ]);
  if (lessonMap.error || cohortMap.error || support.error) throw new Error("Administration details unavailable");
  const hrefForPage = (number: number) => `/admin?${new URLSearchParams({ section: tab.id, q: term, status, sort, page: String(number) })}`;
  const date = timeFormatter("UTC");
  const actions = (row: (typeof rows)[number]) => {
    const lesson = lessonMap.data?.find((item) => item.id === (tab.id === "resources" ? row.detail : row.id));
    if (lesson) return <Link className="text-link" href={`/curriculum?course=${lesson.course_id}&lesson=${lesson.id}`}>Edit lesson</Link>;
    if (tab.id === "programmes") return <Link className="text-link" href={`/curriculum?programme=${row.id}`}>Edit programme</Link>;
    if (tab.id === "performance") return <div className="dashboard-action-list">
      <Link className="text-link" href={`/curriculum?course=${row.id}`}>Open course</Link>
      <Link className="text-link" href={`/admin/review?course=${row.id}`}>Review self-paced learning</Link></div>;
    const cohort = cohortMap.data?.find((item) => item.id === row.id);
    if (cohort) return <div className="dashboard-action-list">
      <Link className="text-link" href={`/curriculum?course=${cohort.course_id}&cohort=${row.id}`}>Edit cohort</Link>
      <Link className="text-link" href={`/admin/review?cohort=${row.id}`}>Review learning</Link></div>;
    if (tab.id === "students" || tab.id === "instructors") return <Link className="text-link" href={`/admin?section=accounts&account=${row.id}`}>Manage account</Link>;
    if (tab.id === "enrolments" && ["pending", "approved"].includes(row.status)) return <div className="dashboard-action-list">
      {process.env.SUPABASE_SECRET_KEY && <EditorDetails title={row.status === "pending" ? "Approve enrolment" : "Resend invitation"}>
        <ActionForm action={approveOrResend} label={row.status === "pending" ? "Approve and invite" : "Resend invitation"}>
          <input type="hidden" name="enrolment" value={row.id} /><input type="hidden" name="intent" value={row.status === "pending" ? "approve" : "resend"} />
        </ActionForm>
      </EditorDetails>}
      {row.status === "approved" && <EditorDetails title="Send approval notice">
        <p>Send an enrolment status email. Use the invitation action for secure account setup.</p>
        <ActionForm action={requestApprovalEmail} label="Queue approval email"><input type="hidden" name="target" value={row.id} /></ActionForm>
      </EditorDetails>}
      {row.status === "approved" && <EditorDetails title="Issue certificate">
        <p>Requires completion of all published lessons.</p>
        <ActionForm action={manageCertificate} label="Issue certificate"><input type="hidden" name="operation" value="issue" />
          <input type="hidden" name="target" value={row.id} /></ActionForm>
      </EditorDetails>}
    </div>;
    if (tab.id === "certificates") return <EditorDetails title="Manage certificate">
      <ActionForm action={manageCertificate} label="Reissue with a new reference"><input type="hidden" name="operation" value="reissue" />
        <input type="hidden" name="target" value={row.id} /></ActionForm>
      {row.status === "issued" && <ActionForm action={manageCertificate} label="Confirm revocation"><input type="hidden" name="operation" value="revoke" />
        <input type="hidden" name="target" value={row.id} /></ActionForm>}
    </EditorDetails>;
    return "—";
  };
  const details = (row: (typeof rows)[number]) => {
    if (tab.id === "resources") return lessonMap.data?.find((item) => item.id === row.detail)?.title ?? "—";
    if (tab.id === "payments") {
      const [currency, minor] = row.detail.split(" ");
      return money(minor, currency);
    }
    return row.detail || "—";
  };
  return <div className="dashboard-live content-flow">{header}
    {tab.id === "settings" && <DashboardPanel title="Student support address" icon={Settings2}>
      <ActionForm action={updateSupport} label="Save address"><Field id="dashboard-support-url" name="url" type="url"
        label="HTTPS contact address" maxLength={400} defaultValue={support.data ?? ""} required /></ActionForm>
    </DashboardPanel>}
    {tab.id === "payments" && <Panel className="content-panel"><p>Review recorded payment states here. Sandbox order management includes Stripe reconciliation, refunds and disputes.</p>
      <Link className="text-link" href="/admin/payments">Manage Stripe sandbox orders</Link>
      <a className="text-link" href="/api/reports/revenue">Download aggregate revenue CSV</a></Panel>}
    {tab.id === "enrolments" && !process.env.SUPABASE_SECRET_KEY &&
      <p className="inline-notice">Invitation and approval actions await Academy server configuration.</p>}
    <DashboardPanel title={tab.name} icon={tab.icon}
      action={tab.id === "programmes" ? <Link className="text-link" href="/curriculum">Create programme</Link> : undefined}>
      <form method="get" action="/admin" className="dashboard-filter">
        <input type="hidden" name="section" value={tab.id} />
        <Field id="admin-query" name="q" type="search" label="Search records" maxLength={120} defaultValue={term} />
        <div className="field"><label htmlFor="admin-status">Status</label><select name="status" id="admin-status" defaultValue={status}>
          <option value="">All statuses</option>{tab.states.map((value) => <option key={value} value={value}>{label(value)}</option>)}
        </select></div>
        <div className="field"><label htmlFor="admin-sort">Sort by</label><select name="sort" id="admin-sort" defaultValue={sort}>
          <option value="recent">Most recent</option><option value="name">Name or reference</option>
        </select></div>
        <Button type="submit">Apply</Button>
        {(term || status || sort !== "recent") && <Link className="text-link" href={`/admin?section=${tab.id}`}>Clear</Link>}
      </form>
      <p className="muted">{(results.data?.[0]?.total ?? 0).toLocaleString("en-GB")} matching records</p>
      <DataTable caption={tab.name} columns={[tab.id === "payments" ? "Order reference" : "Record", "Details", "Status", "Date (UTC)", "Actions"]}
        rows={rows.map((row) => ({ key: row.id, cells: [row.label, details(row), <DashboardStatus key="status" value={row.status} />,
          date.format(new Date(row.occurred_at)), actions(row)] }))} />
      <Pagination page={page} total={results.data?.[0]?.total ?? 0} href={hrefForPage} />
    </DashboardPanel>
  </div>;
}
