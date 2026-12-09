import { StudentDashboard } from "@/components/student-dashboard";
import { queryValue, type Query } from "@/features/dashboard/format";
import { previewMode } from "@/features/auth/config";
import Link from "next/link";
import { FileText } from "lucide-react";
import { Courses, CourseSummary, FeatureCourse, Upcoming } from "@/components/learning";
import { StudentWelcome } from "@/components/preview-interactions";
import { Panel, SectionTitle } from "@/components/ui";

export default async function StudentOverview({ searchParams }: { searchParams: Promise<Query> }) {
  if (!previewMode()) return <StudentDashboard selected={queryValue(await searchParams, "enrolment")} />;
  return <>
    <StudentWelcome />
    <div className="dashboard-grid">
      <div className="dashboard-main"><FeatureCourse /><Courses dashboard /></div>
      <aside className="dashboard-side" aria-label="Schedule and progress">
        <Upcoming /><CourseSummary />
        <Panel className="resource-shortcut"><div className="tile-icon"><FileText size={20} strokeWidth={1.7} aria-hidden="true" /></div>
          <div><SectionTitle title="Resource library" /><Link href="/student/resources" className="text-link">Worksheets and templates</Link></div>
        </Panel>
      </aside>
    </div>
  </>;
}
