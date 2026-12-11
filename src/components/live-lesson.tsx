import { BunnyPlayer } from "./bunny-player";
import { bunnySettings, lessonVideos } from "@/features/video/bunny";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "./auth-forms";
import { ButtonLink, PageTitle, Panel, Progress, SectionTitle, Status } from "./ui";
import { LessonProgress } from "./lesson-progress";
import { requireIdentity } from "@/features/auth/identity";
import { validUuid } from "@/features/auth/policy";
import { submitWork } from "@/features/curriculum/actions";
import { visibleLesson } from "@/features/learning/access";
import type { Database } from "@/lib/database.types";

type PathItem = Database["public"]["Functions"]["lms_learning_path"]["Returns"][number];

export async function LiveLesson({ id, enrolment: selected, staffPreview }: { id: string; enrolment?: string; staffPreview?: boolean }) {
  const user = await requireIdentity();
  const lesson = await visibleLesson(user.client, id);
  if (!lesson || (selected !== undefined && !validUuid(selected))) notFound();
  const client = user.client;
  const [enrolments, media, resources, assessments, assignments, sessions, staff] = await Promise.all([
    client.from("enrolments").select("id,cohort_id").eq("student_id", user.id).eq("course_id", lesson.course_id).eq("status", "approved"),
    client.from("lesson_media").select("lesson_id").eq("lesson_id", id).maybeSingle(),
    client.from("learning_resources").select("id,title").eq("lesson_id", id).order("title"),
    client.from("assessments").select("id,title,instructions,pass_percent,max_attempts,status").eq("lesson_id", id).order("title"),
    client.from("assignments").select("id,title,instructions,status").eq("lesson_id", id).order("title"),
    client.from("cohort_schedule_items").select("id,title,starts_at,ends_at,join_url,cohort_id,status").eq("lesson_id", id).order("starts_at"),
    client.rpc("lms_curriculum_scope", { area: "course", target: lesson.course_id }),
  ]);
  if (staffPreview && !staff.data) notFound();
  const scoped = !staffPreview ? (enrolments.data ?? []).filter((entry) => !selected || entry.id === selected) : [];
  const paths = await Promise.all(scoped.map(async (entry) => ({
    ...entry, outline: (await client.rpc("lms_learning_path", { current_enrolment: entry.id })).data ?? [],
  })));
  const active = paths.find((entry) => entry.outline.some((item) => item.lesson_id === id && item.available));
  if (!active && (selected || !staff.data)) notFound();

  const hosting = bunnySettings();
  const stream = hosting ? (await lessonVideos(id, hosting.provider)).some(item => item.video_assets.status === "ready") : false;

  let outline: PathItem[] = active?.outline ?? [];
  if (!active && staff.data) {
    const { data: records } = await client.from("modules").select("id,title,position,lessons(id,title,duration_minutes,kind,position)")
      .eq("course_id", lesson.course_id).order("position");
    outline = (records ?? []).flatMap((module) => [...module.lessons].sort((a, b) => a.position - b.position).map((entry) => ({
      lesson_id: entry.id, lesson_title: entry.title, module_title: module.title, duration_minutes: entry.duration_minutes ?? 0,
      kind: entry.kind, completed: false, available: true, position_seconds: 0, last_opened: "",
    })));
  }
  const current = outline.find((entry) => entry.lesson_id === id);
  const visible = outline.filter((entry) => entry.available);
  const position = visible.findIndex((entry) => entry.lesson_id === id);
  const prev = position > 0 ? visible[position - 1] : null;
  const next = position >= 0 ? visible[position + 1] : null;
  const lessonHref = (lessonId: string) => `/learn/${lessonId}${active ? `?enrolment=${active.id}` : "?preview=1"}`;
  const complete = outline.filter((entry) => entry.completed).length;
  const learnerSessions = (sessions.data ?? []).filter((session) => active ? session.cohort_id === active.cohort_id && session.status === "published" : true);
  const quiz = (assessments.data ?? []).filter((item) => !active || item.status === "published");
  const tasks = (assignments.data ?? []).filter((item) => !active || item.status === "published");
  const { data: deadlines } = active?.cohort_id && tasks.length ? await client.from("cohort_assignment_deadlines")
    .select("assignment_id,due_at").eq("cohort_id", active.cohort_id).in("assignment_id", tasks.map((item) => item.id)) : { data: [] };
  const { data: profile } = await client.from("profiles").select("time_zone").eq("id", user.id).maybeSingle();
  const format = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: profile?.time_zone ?? "UTC" });

  const renderOutline = () => <Panel className="lesson-outline"><SectionTitle title="Curriculum" />
    {active && <div className="content-flow"><Progress value={outline.length ? Math.round(100 * complete / outline.length) : 0} label="Course completion" /><p>{complete} of {outline.length} lessons completed</p></div>}
    <nav aria-label="Course lessons">
      {outline.map((entry, index) => <div key={entry.lesson_id}>
        {(index === 0 || outline[index - 1].module_title !== entry.module_title) && <p className="outline-module">{entry.module_title}</p>}
        {entry.available ? <Link className="lesson-row" href={lessonHref(entry.lesson_id)} aria-current={entry.lesson_id === id ? "page" : undefined}>
          <span>{entry.lesson_title}{!!entry.duration_minutes && <small>{entry.duration_minutes} minutes</small>}</span>
          {entry.completed && <Status tone="positive">Completed</Status>}
        </Link> : <div className="lesson-row lesson-row--locked"><span>{entry.lesson_title}</span><Status>Locked</Status></div>}
      </div>)}
    </nav>
  </Panel>;

  return <>
    <Link className="back-link" href={active ? "/student/courses" : `/curriculum?course=${lesson.course_id}&lesson=${lesson.id}`}>
      {active ? "My learning" : "Back to editor"}
    </Link>
    <PageTitle eyebrow={active ? "Course room" : "Staff preview"} title={lesson.title} description={lesson.summary} />
    <div className="learning-layout">
      <details className="mobile-outline"><summary>Curriculum and progress</summary>{renderOutline()}</details>
      <div className="content-flow">
        {stream && <BunnyPlayer lesson={id} enrolment={active?.id} position={current?.position_seconds ?? 0} title={lesson.title} />}
        <LessonProgress lesson={id} enrolment={active?.id} position={current?.position_seconds ?? 0}
          completed={current?.completed ?? false} hasMedia={!stream && !!media.data} />
        {(lesson.kind === "video" || lesson.kind === "recording") && !media.data && !stream && <Panel className="content-panel"><p>Video has not been attached yet.</p></Panel>}
        <Panel className="content-panel"><SectionTitle title="Lesson content" /><p className="curriculum-reading">{lesson.body}</p></Panel>
        {!!learnerSessions.length && <Panel className="content-panel"><SectionTitle title="Live sessions" />
          {learnerSessions.map((session) => <div key={session.id} className="editor-row"><strong>{session.title}</strong><span>{format.format(new Date(session.starts_at))}</span>
            {session.join_url && <a className="text-link" rel="noreferrer" href={session.join_url}>Join class</a>}
          </div>)}
        </Panel>}
        {!!resources.data?.length && <Panel className="content-panel"><SectionTitle title="Supporting materials" />
          <ul>{resources.data.map((resource) => <li key={resource.id}><a href={`/api/resources/${resource.id}`} className="text-link">{resource.title}</a></li>)}</ul>
        </Panel>}
        {quiz.map((item) => <LearnerQuiz key={item.id} client={client} assessment={item} lesson={id} enrolment={active?.id} />)}
        {tasks.map((item) => <LearnerAssignment key={item.id} client={client} assignment={item} lesson={id} enrolment={active?.id}
          deadline={deadlines?.find((deadline) => deadline.assignment_id === item.id)?.due_at} formatter={format} />)}
        {(prev || next) && <nav className="editor-row" aria-label="Lesson navigation">
          {prev && <ButtonLink href={lessonHref(prev.lesson_id)} tone="secondary">Previous lesson</ButtonLink>}
          {next && <ButtonLink href={lessonHref(next.lesson_id)}>Next lesson</ButtonLink>}
        </nav>}
      </div>
      <aside className="desktop-outline" aria-label="Course outline">{renderOutline()}</aside>
    </div>
  </>;
}

type Client = Awaited<ReturnType<typeof requireIdentity>>["client"];

async function LearnerQuiz({ client, assessment, lesson, enrolment }: {
  client: Client; assessment: { id: string; title: string; instructions: string; max_attempts: number | null; pass_percent: number };
  lesson: string; enrolment?: string;
}) {
  const [questions, attempts] = await Promise.all([
    client.from("quiz_questions").select("id,prompt,quiz_options(id,label,position)").eq("assessment_id", assessment.id).order("position"),
    enrolment ? client.from("quiz_attempts").select("id,attempt_number").eq("assessment_id", assessment.id).eq("enrolment_id", enrolment).order("attempt_number", { ascending: false })
      : { data: [] },
  ]);
  const latest = attempts.data?.[0];
  const { data: grade } = latest ? await client.from("grades").select("score_percent,feedback").eq("quiz_attempt_id", latest.id).maybeSingle() : { data: null };
  const allowed = enrolment && !!questions.data?.length && (!assessment.max_attempts || (latest?.attempt_number ?? 0) < assessment.max_attempts);
  const questionFields = (questions.data ?? []).map((question) => <fieldset key={question.id} className="editor-fieldset">
    <legend>{question.prompt}</legend>
    {[...question.quiz_options].sort((a,b) => a.position-b.position).map((option) => <label key={option.id}>
      <input type="radio" name={`answer-${question.id}`} value={option.id} required />{option.label}
    </label>)}
  </fieldset>);
  return <Panel className="content-panel"><SectionTitle title={assessment.title} /><p className="curriculum-reading">{assessment.instructions}</p>
    <p>Pass mark {assessment.pass_percent}%</p>
    {grade && <p role="status">Latest score {grade.score_percent}%. {grade.feedback}</p>}
    {allowed ? <ActionForm action={submitWork} label="Submit assessment">
      <input type="hidden" name="kind" value="quiz" /><input type="hidden" name="work" value={assessment.id} />
      <input type="hidden" name="enrolment" value={enrolment} /><input type="hidden" name="lesson" value={lesson} />{questionFields}
    </ActionForm> : !enrolment ? <div className="content-flow">{questionFields}</div> : null}
  </Panel>;
}

async function LearnerAssignment({ client, assignment, lesson, enrolment, deadline, formatter }: {
  client: Client; assignment: { id: string; title: string; instructions: string }; lesson: string; enrolment?: string;
  deadline?: string; formatter: Intl.DateTimeFormat;
}) {
  const { data: submitted } = enrolment ? await client.from("assignment_submissions").select("id,status")
    .eq("assignment_id", assignment.id).eq("enrolment_id", enrolment).eq("attempt_number", 1).maybeSingle() : { data: null };
  const due = deadline ? new Date(deadline) : null;
  return <Panel className="content-panel"><SectionTitle title={assignment.title} />
    <p className="curriculum-reading">{assignment.instructions}</p>
    {due && <p>Due {formatter.format(due)}</p>}
    {submitted ? <Status tone="positive">Submitted</Status> : enrolment ?
      <ActionForm action={submitWork} label="Submit assignment">
        <input type="hidden" name="kind" value="assignment" /><input type="hidden" name="work" value={assignment.id} />
        <input type="hidden" name="enrolment" value={enrolment} /><input type="hidden" name="lesson" value={lesson} />
        <label className="field"><span>Your response</span><textarea name="response" rows={5} required maxLength={20000} /></label>
      </ActionForm> : null}
  </Panel>;
}
