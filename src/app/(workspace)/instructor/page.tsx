import type { Query } from "@/features/dashboard/format";
import { MemberInstructor } from "@/components/member-instructor";
import { previewMode } from "@/features/auth/config";
import { Upcoming } from "@/components/learning";
import { InstructorTable } from "@/components/staff";
import { PageTitle, Status } from "@/components/ui";

export default async function InstructorPage({ searchParams }: { searchParams: Promise<Query> }) {
  if (!previewMode()) return <MemberInstructor query={await searchParams} />;
  return <><PageTitle eyebrow="Staff preview" title="Instructor workspace" description="Review sample student work and prepare for cohort sessions."><Status tone="plum">Sample cohort data</Status></PageTitle>
    <div className="dashboard-grid"><div className="content-flow">
      <InstructorTable />
    </div><aside><Upcoming /></aside></div>
  </>;
}
