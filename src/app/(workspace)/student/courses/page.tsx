import { MemberLearning } from "@/components/member-learning";
import { previewMode } from "@/features/auth/config";
import { Courses, FeatureCourse } from "@/components/learning";
import { PageTitle, SectionTitle } from "@/components/ui";

export default async function CoursesPage({ searchParams }: { searchParams: Promise<{ enrolment?: string }> }) {
  if (!previewMode()) return <MemberLearning view="courses" selected={(await searchParams).enrolment} />;
  return <><PageTitle eyebrow="Student workspace" title="My learning" description="Return to your programme or revisit a practice lesson." />
    <div className="content-flow wide-content"><FeatureCourse /><div><SectionTitle title="Courses and lessons" /><Courses /></div></div>
  </>;
}
