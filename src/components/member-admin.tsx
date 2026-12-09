import { ActionForm, EmailField } from "@/components/auth-forms";
import { approveOrResend, inviteOrAssign, manageAccount } from "@/features/auth/admin";
import { serviceClient } from "@/features/auth/client";
import { requireIdentity } from "@/features/auth/identity";
import { DataTable, Field, PageTitle, Panel, SectionTitle, Status } from "./ui";
import { validUuid } from "@/features/auth/policy";

export async function MemberAdmin({ embedded = false, account }: { embedded?: boolean; account?: string }) {
  const actor = await requireIdentity("admin");
  if (!process.env.SUPABASE_SECRET_KEY) return <PageTitle title="Administration portal" description="Account management is awaiting Academy configuration." />;
  const service = serviceClient();
  const requestedAccount = validUuid(account) ? await actor.client.from("profiles").select("id,display_name,suspended_at").eq("id", account).maybeSingle() : undefined;
  const [people, roles, offerings, cohorts, courses, enrolments, activity] = await Promise.all([
    actor.client.from("profiles").select("id,display_name,suspended_at").order("display_name").limit(100),
    service.from("user_roles").select("user_id,role_code").in("role_code", ["admin", "super_admin", "instructor"]),
    actor.client.from("offerings").select("id,course_id,mode").eq("status", "published").limit(100),
    actor.client.from("cohorts").select("id,name,offering_id").eq("status", "published").order("name").limit(100),
    actor.client.from("courses").select("id,title").eq("status", "published"),
    actor.client.from("enrolments").select("id,status,student_id,course_id").in("status", ["pending", "approved"])
      .order("created_at", { ascending: false }).limit(100),
    service.from("audit_logs").select("id,created_at,action,actor_id,entity_id")
      .in("entity_type", ["profile", "enrolment"]).order("created_at", { ascending: false }).limit(40),
  ]);
  if ([people, roles, offerings, cohorts, courses, enrolments, activity].some((result) => result.error)) {
    throw new Error("Administration records unavailable");
  }
  const title = (id: string) => courses.data?.find((course) => course.id === id)?.title ?? "Programme";
  const accounts = [...(people.data ?? [])];
  if (requestedAccount?.data && !accounts.some((person) => person.id === account)) accounts.unshift(requestedAccount.data);
  const name = (id: string | null) => accounts.find((profile) => profile.id === id)?.display_name || id || "System";
  const protectedAccounts = new Set((roles.data ?? []).filter((role) => ["admin", "super_admin"].includes(role.role_code)).map((role) => role.user_id));
  return <>{!embedded && <PageTitle eyebrow="Staff workspace" title="Administration portal" description="Manage eligible enrolments, invitations and account access." />}
    <div className="content-flow">
      <div className="account-admin-grid">
        <Panel className="content-panel"><SectionTitle title="Assign programme and invite" />
          <p>Use this form for sponsored access. Review an existing order-linked enrolment in the table below.</p>
          <ActionForm action={inviteOrAssign} label="Apply enrolment">
            <EmailField id="invite-email" />
            <div className="field"><label htmlFor="invite-offering">Programme offering</label>
              <select id="invite-offering" name="offering" defaultValue="" required>
                <option value="" disabled>Choose an offering</option>
                {offerings.data?.map((item) => <option key={item.id} value={item.id}>{title(item.course_id)} · {item.mode === "self_paced" ? "Self-paced" : "Instructor-led"}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="invite-cohort">Cohort (instructor-led)</label>
              <select id="invite-cohort" name="cohort"><option value="">No cohort</option>
                {cohorts.data?.map((item) => <option key={item.id} value={item.id}>{item.name} · {title(offerings.data?.find((offering) => offering.id === item.offering_id)?.course_id ?? "")}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="invite-intent">Action</label>
              <select id="invite-intent" name="intent"><option value="invite">Assign and send invitation</option><option value="assign">Assign without email</option></select>
            </div>
          </ActionForm>
        </Panel>
        <Panel className="content-panel"><SectionTitle title="Manage accounts" />
          <ActionForm action={manageAccount} label="Update account">
            <div className="field"><label htmlFor="managed-account">Account</label>
              <select id="managed-account" name="target" defaultValue={account ?? ""}><option value="">Choose an account</option>
                {accounts.filter((person) => !protectedAccounts.has(person.id)).map((person) => <option key={person.id} value={person.id}>
                  {name(person.id)}{roles.data?.some((role) => role.user_id === person.id && role.role_code === "instructor") ? " · Instructor" : ""}{person.suspended_at ? " · Suspended" : ""}
                </option>)}
              </select>
            </div>
            <Field id="managed-email" name="email" type="email" label="Or find by registered email" maxLength={254} />
            <div className="field"><label htmlFor="account-operation">Account operation</label>
              <select id="account-operation" name="operation">
                <option value="suspend">Suspend account and revoke sessions</option><option value="restore">Restore account</option>
                <option value="add_instructor">Grant instructor role</option><option value="remove_instructor">Remove instructor role and cohort assignments</option>
                <option value="assign_cohort">Assign instructor to cohort</option><option value="remove_cohort">Remove instructor from cohort</option>
              </select>
            </div>
            <div className="field"><label htmlFor="managed-cohort">Cohort (for assignment changes)</label>
              <select id="managed-cohort" name="cohort"><option value="">No cohort</option>
                {cohorts.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
          </ActionForm>
        </Panel>
      </div>
      <Panel className="content-panel"><SectionTitle title="Enrolment and invitation review" />
        <DataTable caption="Enrolments" columns={["Account", "Programme", "State", "Action"]} rows={(enrolments.data ?? []).map((row) => ({
          key: row.id,
          cells: [name(row.student_id), title(row.course_id), <Status key="status">{row.status}</Status>,
            <ActionForm key="action" action={approveOrResend} label={row.status === "pending" ? "Approve and invite" : "Resend invitation"}>
              <input type="hidden" name="enrolment" value={row.id} /><input type="hidden" name="intent" value={row.status === "pending" ? "approve" : "resend"} />
            </ActionForm>],
        }))} />
      </Panel>
      <Panel className="content-panel"><SectionTitle title="Recent account activity" />
        <DataTable caption="Recent account and enrolment activity" columns={["Time (UTC)", "Event", "Actor", "Record"]} rows={(activity.data ?? []).map((event) => ({
          key: String(event.id), cells: [new Intl.DateTimeFormat("en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" }).format(new Date(event.created_at)),
            event.action, name(event.actor_id), event.entity_id ?? "—"],
        }))} />
      </Panel>
    </div>
  </>;
}
