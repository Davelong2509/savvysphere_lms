import { StudentDashboard } from "@/components/student-dashboard";
import { queryValue, type Query } from "@/features/dashboard/format";
import { previewMode } from "@/features/auth/config";
import Link from "next/link";
import { lessons } from "@/features/preview/data";
import { FileText } from "lucide-react";
import { Courses, FeatureCourse, Upcoming } from "@/components/learning";
import { StudentWelcome } from "@/components/preview-interactions";
import { Panel, SectionTitle, PageTitle, EmptyState } from "@/components/ui";

export default async function StudentOverview({ searchParams }: { searchParams: Promise<Query> }) {
  const query=await searchParams;
  const view=queryValue(query,"view");
  if (!previewMode()) return <StudentDashboard selected={queryValue(query, "enrolment")} view={view}/>;
  if (["assignments","assessments","certificates","announcements","payments"].includes(view)) {
    const title={assignments:"Assignments",assessments:"Assessments",certificates:"Certificates",announcements:"Announcements",payments:"Payment history"}[view]!;
    return <><PageTitle title={title} description="Design preview · sample learning activity"/><Panel className="content-panel">{view==="assignments" ? <div className="resource-row"><div><h3>Ownership worksheet</h3><p>Due 14 December · Sample assignment</p></div><Link href={`/learn/${lessons[0].id}`} className="button button--primary">Open assignment</Link></div> : <EmptyState title={`No sample ${title.toLowerCase()} available`}/>}</Panel></>
  }
  return <div className="student-home student-preview-home content-flow">
    <StudentWelcome />
    <div className="dashboard-grid">
      <div className="dashboard-main"><FeatureCourse /><Courses dashboard /></div>
      <aside className="dashboard-side" aria-label="Schedule and progress">
        <Upcoming />
        <Panel className="resource-shortcut"><div className="tile-icon"><FileText size={20} strokeWidth={1.7} aria-hidden="true" /></div>
          <div><SectionTitle title="Resource library" /><Link href="/student/resources" className="text-link">Worksheets and templates</Link></div>
        </Panel>
      </aside>
    </div>
  </div>;
}
