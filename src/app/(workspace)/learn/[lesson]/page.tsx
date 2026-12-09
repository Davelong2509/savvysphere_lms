import { previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";
import { visibleLesson } from "@/features/learning/access";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, LockKeyhole, Play } from "lucide-react";
import { ResourceList, VideoPlayer } from "@/components/learning";
import { AssignmentUpload } from "@/components/preview-interactions";
import { ButtonLink, EmptyState, PageTitle, Panel, SectionTitle, Status } from "@/components/ui";
import { lessons } from "@/features/preview/data";

export function generateStaticParams() {
  return lessons.map(({ id }) => ({ lesson: id }));
}

export default async function LessonPage({ params }: { params: Promise<{ lesson: string }> }) {
  const { lesson } = await params;
  if (!previewMode()) {
    const user = await requireIdentity();
    const record = await visibleLesson(user.client, lesson);
    if (!record) notFound();
    const { data: resources } = await user.client.from("learning_resources").select("id,title").eq("lesson_id", record.id);
    return <>
      <Link href="/student/courses" className="back-link">My learning</Link>
      <PageTitle eyebrow="Course room" title={record.title} />
      <div className="content-flow wide-content">
        <Panel className="content-panel"><SectionTitle title="Lesson overview" /><p style={{ whiteSpace: "pre-wrap" }}>{record.body}</p></Panel>
        {!!resources?.length && <Panel className="content-panel"><SectionTitle title="Downloadable resources" />
          <ul>{resources.map((resource) => <li key={resource.id}><a href={`/api/resources/${resource.id}`} className="text-link">{resource.title}</a></li>)}</ul>
        </Panel>}
      </div>
    </>;
  }
  const current = lessons.find((entry) => entry.id === lesson);
  if (!current) notFound();

  return <>
    <Link href="/student/courses" className="back-link">My learning / Data Governance Programme</Link>
    <PageTitle eyebrow="Course room" title={current.title} />
    <div className="learning-layout">
      <details className="mobile-outline"><summary>Course outline</summary><CourseOutline current={current.id} compact /></details>
      <div className="content-flow">
        {current.released ? <>
          <VideoPlayer title={current.title} />
          <Panel className="content-panel"><SectionTitle title="Lesson overview" /><p>{current.body}</p></Panel>
          <Panel className="content-panel"><SectionTitle title="Downloadable resources" /><ResourceList /></Panel>
          <Panel className="content-panel"><SectionTitle title="Assignment preview" /><p>Use the worksheet to identify the owner, steward and escalation contact for one dataset.</p><AssignmentUpload /></Panel>
        </> : <Panel><EmptyState title="This lesson is locked"><p>The cohort lesson becomes available when the Academy releases it.</p><ButtonLink href="/student/calendar" tone="secondary">View cohort schedule</ButtonLink></EmptyState></Panel>}
      </div>
      <aside aria-label="Course outline" className="desktop-outline"><CourseOutline current={current.id} /></aside>
    </div>
  </>;
}


function CourseOutline({ current, compact = false }: { current: string; compact?: boolean }) {
  return <Panel className="lesson-outline">
    {!compact && <SectionTitle title="Course outline" />}
    <div className="outline-module"><BookOpen size={17} aria-hidden="true" /> Governance foundations</div>
    <nav aria-label="Lessons">
      {lessons.map((entry) => {
        const Icon = entry.released ? Play : LockKeyhole;
        return <Link key={entry.id} href={`/learn/${entry.id}`} aria-current={entry.id === current ? "page" : undefined} className="lesson-row">
          <Icon size={17} aria-hidden="true" /><span>{entry.title}<small>{entry.duration}</small></span>{!entry.released && <Status>Locked</Status>}
        </Link>;
      })}
    </nav>
  </Panel>;
}
