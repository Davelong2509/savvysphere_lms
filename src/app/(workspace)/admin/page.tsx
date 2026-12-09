import { AdminDashboard } from "@/components/admin-dashboard";
import type { Query } from "@/features/dashboard/format";
import { previewMode } from "@/features/auth/config";
import { ActivityChart, AdminTable } from "@/components/staff";
import { PageTitle, Panel, Status } from "@/components/ui";

export default async function AdminPage({ searchParams }: { searchParams: Promise<Query> }) {
  if (!previewMode()) return <AdminDashboard query={await searchParams} />;
  return <><PageTitle eyebrow="Staff preview" title="Administration portal" description="Review payments and enrolment access as separate states."><Status tone="plum">Sample order data</Status></PageTitle>
    <div className="content-flow">
      <div className="admin-summary">
        <Panel><span>Sample orders</span><strong>3</strong></Panel>
        <Panel><span>Payments confirmed</span><strong>2</strong></Panel>
        <Panel><span>Orders awaiting payment</span><strong>1</strong></Panel>
      </div>
      <AdminTable />
      <Panel className="content-panel wide-content"><ActivityChart label="Sample payments received" points={[{ label: "Sep", value: 5 }, { label: "Oct", value: 8 }, { label: "Nov", value: 6 }, { label: "Dec", value: 9 }]} /></Panel>
    </div>
  </>;
}
