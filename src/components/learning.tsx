import Link from "next/link";
import { BookOpen, CalendarDays, Download, FileText, ListChecks, Play, ShieldCheck } from "lucide-react";
import { lessons, programmes, resources, schedule } from "@/features/preview/data";
import { ScheduleItem } from "./preview-interactions";
import { ButtonLink, Panel, Progress, SectionTitle, Status } from "./ui";

export function FeatureCourse() {
  return <section className="feature-course" aria-labelledby="featured-programme">
    <div className="feature-content">
      <p className="eyebrow feature-label"><Play size={14} fill="currentColor" aria-hidden="true" /> Continue learning</p>
      <h2 id="featured-programme">Data Governance<br className="feature-break" /> Programme</h2>
      <p>Next lesson · {lessons[0].title}</p>
      <ButtonLink href={`/learn/${lessons[0].id}`}><Play size={16} aria-hidden="true" fill="currentColor" /> Resume lesson</ButtonLink>
    </div>
  </section>;
}

export function CourseCard({ mode, percent, href, title, detail }: {
  mode: string;
  percent: number;
  href: string;
  title: string;
  detail: string;
}) {
  const InstructorIcon = mode === "Instructor-led" ? ShieldCheck : BookOpen;
  return <Link href={href} className="course-card">
    <span className="tile-icon"><InstructorIcon size={22} strokeWidth={1.6} aria-hidden="true" /></span>
    <div className="course-card-content">
      <div className="course-card-kicker">{mode}</div><h3>{title}</h3>
      <p>{detail}</p>
      <div className="course-progress"><Progress label={`${title} progress`} value={percent} /><strong>{percent}%</strong></div>
    </div>
  </Link>;
}

export function Courses({ dashboard = false }: { dashboard?: boolean }) {
  return <section>
    {dashboard && <SectionTitle title="My learning"><Link href="/student/courses" className="text-link">View my learning</Link></SectionTitle>}
    <div className="course-list">
      <CourseCard title={programmes.governance.title} mode="Instructor-led" detail="December cohort · 7 of 12 lessons" percent={58} href="/learn/data-ownership" />
      <CourseCard title="Business glossary" mode="Practice lesson" detail="Definitions and ownership" percent={0} href="/learn/business-glossary" />
    </div>
  </section>;
}

export function Upcoming() {
  return <Panel className="upcoming">
    <SectionTitle title="Upcoming">
      <Link href="/student/calendar" className="icon-button" aria-label="View full schedule"><CalendarDays size={18} strokeWidth={1.7} /></Link>
    </SectionTitle>
    {schedule.map((event) => <ScheduleItem key={event.id} event={event} />)}
  </Panel>;
}

export function ResourceList() {
  return <div className="resource-list">{resources.map((resource) => <div key={resource.url} className="resource-row">
    <span className="tile-icon"><FileText size={23} strokeWidth={1.6} aria-hidden="true" /></span>
    <div><h3>{resource.title}</h3><p>{resource.description}</p></div>
    <a className="button button--secondary" href={resource.url} download><Download size={17} aria-hidden="true" />Download<span className="sr-only"> {resource.title}</span></a>
  </div>)}</div>;
}

export function CourseSummary() {
  return <Panel className="summary-panel">
    <div className="summary-heading"><span className="tile-icon"><ListChecks size={20} aria-hidden="true" /></span><h2>Programme progress</h2></div>
    <div className="progress-stat"><strong>58<span>%</span></strong><span>7 of 12 lessons</span></div>
    <Progress value={58} label="Programme progress" />
    <p>Data Governance Programme</p>
  </Panel>;
}

export function VideoPlayer({ title }: { title: string }) {
  return <div className="video-wrap">
    <video aria-label={`Preview video for ${title}`} controls controlsList="nodownload" playsInline preload="metadata" poster="/academy/lesson-poster.webp">
      <source src="/academy/lesson-preview.mp4" type="video/mp4" />
      <track kind="captions" src="/academy/lesson-preview.vtt" srcLang="en" label="English" default />
      Your browser does not support this video.
    </video>
    <div className="video-caption"><Status>Sample video</Status><span>Course video will be supplied by the Academy.</span></div>
  </div>;
}
