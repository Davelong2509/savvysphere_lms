import { MemberLearning } from "@/components/member-learning";
import { previewMode } from "@/features/auth/config";
import Link from "next/link";
import { BookOpen, LockKeyhole } from "lucide-react";
import { lessons } from "@/features/preview/data";
import { Courses, FeatureCourse } from "@/components/learning";
import { PageTitle, SectionTitle, Panel, Status } from "@/components/ui";

export default async function CoursesPage({ searchParams }: { searchParams: Promise<{ enrolment?: string }> }) {
  const query=await searchParams;
  if (!previewMode()) return <MemberLearning view="courses" selected={query.enrolment} />;
  if (query.enrolment==="preview") return <><Link href="/student/courses" className="back-link">All programmes</Link><PageTitle title="Programme overview" description="Design preview · sample Data Governance Programme"/><div className="content-flow wide-content"><FeatureCourse/><Panel className="content-panel"><SectionTitle title="Curriculum"/><details className="module-group" open><summary>Governance foundations<small>3 sample lessons</small></summary>{lessons.map(item=>{const Icon=item.released?BookOpen:LockKeyhole;return <Link key={item.id} href={`/learn/${item.id}`} className="lesson-row"><Icon size={18}/><span>{item.title}<small>{item.duration}</small></span>{!item.released && <Status>Locked</Status>}</Link>})}</details></Panel></div></>;
  return <><PageTitle eyebrow="Student workspace" title="My learning" description="Return to your programme or revisit a practice lesson." />
    <div className="content-flow wide-content"><FeatureCourse /><div><SectionTitle title="Courses and lessons" /><Courses /></div></div>
  </>;
}
