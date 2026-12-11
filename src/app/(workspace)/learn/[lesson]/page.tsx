import { previewMode } from "@/features/auth/config";
import { Classroom } from "@/components/classroom";
import { LiveLesson } from "@/components/live-lesson";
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

export default async function LessonPage({ params, searchParams }: {
  params: Promise<{ lesson: string }>; searchParams: Promise<{ enrolment?: string; preview?: string }>;
}) {
  const { lesson } = await params;
  if (!previewMode()) {
    const query = await searchParams;
    return <LiveLesson id={lesson} enrolment={query.enrolment} staffPreview={query.preview === "1"} />;
  }
  const current = lessons.find((entry) => entry.id === lesson);
  if (!current) notFound();

  const currentIndex=lessons.findIndex(entry=>entry.id===current.id);
  const previous=lessons[currentIndex-1];
  const next=lessons[currentIndex+1];
  return <Classroom back="/student/courses" backLabel="My learning" course="Data Governance Programme" outline={<CourseOutline current={current.id}/>}>
        <PageTitle eyebrow="Governance foundations" title={current.title} />
        <div className="lesson-meta"><Status>{current.released?"Video lesson":"Locked"}</Status><span>{current.duration}</span></div>
        {current.released ? <>
          <VideoPlayer title={current.title} />
          <Panel className="content-panel"><SectionTitle title="Lesson overview" /><p>{current.body}</p></Panel>
          <Panel className="content-panel"><SectionTitle title="Downloadable resources" /><ResourceList /></Panel>
          <Panel className="content-panel"><SectionTitle title="Assignment preview" /><p>Use the worksheet to identify the owner, steward and escalation contact for one dataset.</p><AssignmentUpload /></Panel>
        </> : <Panel><EmptyState title="This lesson is locked"><p>The cohort lesson becomes available when the Academy releases it.</p><ButtonLink href="/student/calendar" tone="secondary">View cohort schedule</ButtonLink></EmptyState></Panel>}
      <nav className="lesson-pagination" aria-label="Lesson navigation">
        {previous && <ButtonLink href={`/learn/${previous.id}`} tone="secondary">Previous lesson</ButtonLink>}
        {next && next.released && <ButtonLink href={`/learn/${next.id}`}>Next lesson</ButtonLink>}
      </nav>
  </Classroom>;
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
