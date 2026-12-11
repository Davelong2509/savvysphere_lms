import { notFound } from "next/navigation";
import { requireIdentity } from "@/features/auth/identity";
import { updatePrivacyRequest } from "@/features/privacy/actions";
import { ActionForm } from "@/components/auth-forms";
import { ButtonLink, DataTable, PageTitle, Panel } from "@/components/ui";
import { label, pageNumber, timeFormatter } from "@/features/dashboard/format";

export default async function PrivacyQueue({ searchParams }: {searchParams:Promise<{page?:string}>}) {
  const {client,context} = await requireIdentity("admin");
  if (!context.role_codes.includes("super_admin")) notFound();
  const query=await searchParams;
  const page=pageNumber(typeof query.page==="string" ? query.page : "");
  const {data,error,count} = await client.from("privacy_requests").select(
    "id,kind,status,created_at,profiles!privacy_requests_requester_id_fkey(display_name)",{count:"exact"},
  ).order("created_at").order("id").range((page-1)*25,page*25-1);
  if (error) throw new Error("Privacy requests could not be loaded");
  return <div className="dashboard-live content-flow">
    <PageTitle title="Privacy requests" description="Verify the requester and record the approved disposition after completing the review." />
    <Panel className="content-panel"><DataTable caption="Academy privacy requests" columns={["Requester","Type","Received (UTC)","Status","Review"]}
      rows={(data ?? []).map(row=>({key:row.id,cells:[row.profiles?.display_name || "Academy member",label(row.kind),
        timeFormatter("UTC").format(new Date(row.created_at)),label(row.status),
        ["submitted","reviewing"].includes(row.status) ? <ActionForm key={row.id} action={updatePrivacyRequest} label="Record status">
          <input type="hidden" name="target" value={row.id} />
          <label className="field"><span>Disposition</span><select name="operation" defaultValue="reviewing">
            <option value="reviewing">Reviewing</option><option value="resolved">Resolved</option><option value="declined">Declined</option>
          </select></label>
        </ActionForm> : "Closed"]}))} />
      <nav className="actions-row" aria-label="Privacy request pages">
        {page>1 && <ButtonLink tone="secondary" href={`/admin/privacy?page=${page-1}`}>Previous</ButtonLink>}
        {page*25<(count ?? 0) && <ButtonLink tone="secondary" href={`/admin/privacy?page=${page+1}`}>Next</ButtonLink>}
      </nav>
    </Panel>
  </div>;
}
