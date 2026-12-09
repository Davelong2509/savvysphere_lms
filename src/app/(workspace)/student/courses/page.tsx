import { Courses, FeatureCourse } from "@/components/learning";
import { PageTitle, SectionTitle } from "@/components/ui";

export default function CoursesPage() {
  return <><PageTitle eyebrow="Student workspace" title="My learning" description="Return to your programme or revisit a practice lesson." />
    <div className="content-flow wide-content"><FeatureCourse /><div><SectionTitle title="Courses and lessons" /><Courses /></div></div>
  </>;
}
