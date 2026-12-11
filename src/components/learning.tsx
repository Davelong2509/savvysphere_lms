import Link from "next/link";
import Image from "next/image";
import { BookOpen, CalendarDays, Download, FileText, ListChecks, ShieldCheck, ArrowRight } from "lucide-react";
import { lessons, programmes, resources, schedule } from "@/features/preview/data";
import { ScheduleItem } from "./preview-interactions";
import { ButtonLink, Panel, Progress, SectionTitle, Status } from "./ui";

export function FeatureCourse() {
  return <section className="dashboard-feature learner-resume" aria-labelledby="featured-programme">
    <div className="resume-copy">
      <p className="eyebrow">Continue learning</p>
      <h2 id="featured-programme">Data Governance Programme</h2>
      <div className="lesson-meta"><Status tone="plum">Instructor-led</Status><span>December cohort</span></div>
      <div className="dashboard-progress"><Progress value={58} label="Course progress"/><small>7 of 12 sample lessons completed</small></div>
      <div className="resume-next"><span className="muted">Governance foundations · {lessons[0].duration}</span><h3>{lessons[0].title}</h3>
      <ButtonLink href={`/learn/${lessons[0].id}`}>Resume lesson <ArrowRight size={17}/></ButtonLink></div>
    </div>
    <div className="resume-art"><Image src="/academy/course-feature.webp" alt="" fill sizes="(max-width: 800px) 100vw, 320px" /></div>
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
    <span className={`course-thumbnail ${mode==="Instructor-led"?"course-thumbnail--governance":""}`}><InstructorIcon size={25} strokeWidth={1.6} aria-hidden="true" /></span>
    <div className="course-card-content">
      <div className="course-card-kicker">{mode}</div><h3>{title}</h3>
      <p>{detail}</p>
      <div className="course-progress"><Progress label={`${title} progress`} value={percent} /><strong>{percent}%</strong></div>
    </div><ArrowRight className="course-card-arrow" size={17} aria-hidden="true"/>
  </Link>;
}

export function Courses({ dashboard = false }: { dashboard?: boolean }) {
  return <section>
    {dashboard && <SectionTitle title="My learning"><Link href="/student/courses" className="text-link">View my learning</Link></SectionTitle>}
    <div className="course-list">
      <CourseCard title={programmes.governance.title} mode="Instructor-led" detail="December cohort · 7 of 12 lessons" percent={58} href="/student/courses?enrolment=preview" />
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

export function ResourceList({search="",type=""}:{search?:string;type?:string}={}) {
  return <div className="resource-list">{resources.filter(resource=>resource.title.toLowerCase().includes(search.toLowerCase())&&(!type||resource.url.endsWith("."+type))).map((resource) => <div key={resource.url} className="resource-row">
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
