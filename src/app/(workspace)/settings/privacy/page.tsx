import { notFound } from "next/navigation";
import { previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";
import { updatePrivacyRequest } from "@/features/privacy/actions";
import { ActionForm } from "@/components/auth-forms";
import { PageTitle, Panel, SectionTitle, Status } from "@/components/ui";
import { label, timeFormatter } from "@/features/dashboard/format";

export default async function PrivacyPage() {
  if (previewMode()) notFound();
  const user = await requireIdentity();
  const {data,error} = await user.client.from("privacy_requests").select("id,kind,status,created_at").eq("requester_id",user.id)
    .order("created_at",{ascending:false}).limit(30);
  if (error) throw new Error("Privacy activity is unavailable");
  return <div className="dashboard-live content-flow">
    <PageTitle title="Privacy and your data" eyebrow="Account" />
    <Panel className="content-panel">
      <SectionTitle title="Access your information" />
      <p>Download your account summary, or ask the Academy for a fuller copy of the information it holds about you.</p>
      <a className="text-link" href="/api/account/export">Download account summary (JSON)</a>
      <ActionForm action={updatePrivacyRequest} label="Request a full copy">
        <input type="hidden" name="operation" value="request" /><input type="hidden" name="kind" value="access" />
      </ActionForm>
    </Panel>
    <Panel className="content-panel"><SectionTitle title="Request deletion" />
      <p>The Academy will review your request. Submitting it does not delete your account or records automatically.</p>
      <ActionForm action={updatePrivacyRequest} label="Request deletion">
        <input type="hidden" name="operation" value="request" /><input type="hidden" name="kind" value="erasure" />
      </ActionForm>
    </Panel>
    <Panel className="content-panel"><SectionTitle title="Recent requests" />
      {data?.length ? data.map(row=><article className="notification-row" key={row.id}>
        <div><strong>{row.kind==="erasure" ? "Deletion" : "Access"}</strong>
          <p>{timeFormatter("UTC").format(new Date(row.created_at))} UTC</p><Status>{label(row.status)}</Status></div>
        {["submitted","reviewing"].includes(row.status) && <ActionForm action={updatePrivacyRequest} label="Withdraw request">
          <input type="hidden" name="operation" value="withdraw" /><input type="hidden" name="target" value={row.id} />
        </ActionForm>}
      </article>) : <p>You have no privacy requests.</p>}
    </Panel>
  </div>;
}
