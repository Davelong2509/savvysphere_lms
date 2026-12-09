import type { Query } from "@/features/dashboard/format";
import { MemberInstructor } from "@/components/member-instructor";
import { previewMode } from "@/features/auth/config";
import { Upcoming } from "@/components/learning";
import { ActivityChart, InstructorTable } from "@/components/staff";
import { PageTitle, Panel, Status } from "@/components/ui";

export default async function InstructorPage({ searchParams }: { searchParams: Promise<Query> }) {
  if (!previewMode()) return <MemberInstructor query={await searchParams} />;
  return <><PageTitle eyebrow="Staff preview" title="Instructor workspace" description="Review sample student work and prepare for cohort sessions."><Status tone="plum">Sample cohort data</Status></PageTitle>
    <div className="dashboard-grid"><div className="content-flow">
      <InstructorTable /><Panel className="content-panel"><ActivityChart label="Sample submissions this week" points={[{ label: "Mon", value: 4 }, { label: "Tue", value: 7 }, { label: "Wed", value: 5 }, { label: "Thu", value: 9 }, { label: "Fri", value: 6 }]} /></Panel>
    </div><aside><Upcoming /></aside></div>
  </>;
}
