import { BookOpen, CheckCircle2, ClipboardCheck, LockKeyhole, PlayCircle, Video } from "lucide-react";
import { Classroom } from "./classroom";
import { joinWindow } from "@/features/zoom/policy";
import { BunnyPlayer } from "./bunny-player";
import { bunnySettings, lessonVideos } from "@/features/video/bunny";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "./auth-forms";
import { ButtonLink, PageTitle, Panel, SectionTitle, Status } from "./ui";
import { LessonProgress } from "./lesson-progress";
import { requireIdentity } from "@/features/auth/identity";
import { validUuid } from "@/features/auth/policy";
import { startAssessment, submitWork } from "@/features/curriculum/actions";
import { visibleLesson } from "@/features/learning/access";
import type { Database } from "@/lib/database.types";

type PathItem = Database["public"]["Functions"]["lms_learning_path"]["Returns"][number];

export async function LiveLesson({ id, enrolment: selected, staffPreview }: { id: string; enrolment?: string; staffPreview?: boolean }) {
  const user = await requireIdentity();
  const lesson = await visibleLesson(user.client, id);
  if (!lesson || (selected !== undefined && !validUuid(selected))) notFound();
  const client = user.client;
  const [enrolments, media, resources, assessments, assignments, sessions, staff, recordings, course] = await Promise.all([
    client.from("enrolments").select("id,cohort_id").eq("student_id", user.id).eq("course_id", lesson.course_id).eq("status", "approved"),
    client.from("lesson_media").select("lesson_id").eq("lesson_id", id).maybeSingle(),
    client.from("learning_resources").select("id,title,assignment_id").eq("lesson_id", id).order("title"),
    client.from("assessments").select("id,title,instructions,pass_percent,max_attempts,status,due_at,time_limit_minutes").eq("lesson_id", id).order("title"),
    client.from("assignments").select("id,title,instructions,status,due_at,rubric,allow_zip").eq("lesson_id", id).order("title"),
    client.from("cohort_schedule_items").select("id,title,starts_at,ends_at,join_enabled,has_attendee_link,cancelled_at,description,cohort_id,status").eq("lesson_id", id).order("starts_at"),
    client.rpc("lms_curriculum_scope", { area: "course", target: lesson.course_id }),
    client.from("zoom_recordings").select("id,title,live_classes!inner(cohort_id)").eq("lesson_id",id).not("released_at","is",null),
    client.from("courses").select("title").eq("id",lesson.course_id).maybeSingle(),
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
  const availableRecordings=(recordings.data ?? []).filter(row=>!active || row.live_classes?.cohort_id===active.cohort_id);
  const now=new Date().getTime();
  const quiz = (assessments.data ?? []).filter((item) => !active || item.status === "published");
  const tasks = (assignments.data ?? []).filter((item) => !active || item.status === "published");
  const { data: deadlines } = active?.cohort_id && tasks.length ? await client.from("cohort_assignment_deadlines")
    .select("assignment_id,due_at").eq("cohort_id", active.cohort_id).in("assignment_id", tasks.map((item) => item.id)) : { data: [] };
  const { data: profile } = await client.from("profiles").select("time_zone").eq("id", user.id).maybeSingle();
  const format = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: profile?.time_zone ?? "UTC" });

  const groups: { title: string; lessons: PathItem[] }[] = [];
  for (const entry of outline) {
    if (groups.at(-1)?.title !== entry.module_title) groups.push({title:entry.module_title,lessons:[]});
    groups.at(-1)!.lessons.push(entry);
  }
  const renderOutline = () => <Panel className="lesson-outline"><SectionTitle title="Curriculum" />
    <nav aria-label="Course lessons">
      {groups.map((group,index)=><details className="module-group" key={index} open={group.lessons.some(item=>item.lesson_id===id) || index===0}>
        <summary><span>{group.title}</span><small>{group.lessons.filter(item=>item.completed).length}/{group.lessons.length}</small></summary>
        {group.lessons.map(entry=>{
          const Icon = entry.completed ? CheckCircle2 : !entry.available ? LockKeyhole : ["video","recording"].includes(entry.kind) ? PlayCircle : entry.kind==="live" ? Video : entry.kind==="assessment" || entry.kind==="assignment" ? ClipboardCheck : BookOpen;
          const text=<><Icon size={17} aria-hidden="true"/><span>{entry.lesson_title}<small>{entry.duration_minutes ? `${entry.duration_minutes} min · ` : ""}{entry.completed ? "Completed" : !entry.available ? "Locked · release or prerequisite" : entry.kind.replaceAll("_"," ")}</small></span></>;
          return entry.available ? <Link key={entry.lesson_id} className="lesson-row" href={lessonHref(entry.lesson_id)} aria-current={entry.lesson_id===id?"page":undefined}>{text}</Link>
            : <div key={entry.lesson_id} className="lesson-row lesson-row--locked">{text}</div>;
        })}
      </details>)}
    </nav>
  </Panel>;
  return <Classroom back={active ? `/student/courses?enrolment=${active.id}` : `/curriculum?course=${lesson.course_id}&lesson=${lesson.id}`}
    backLabel={active ? "My learning" : "Back to editor"} course={course.data?.title ?? "Course room"} completed={active ? complete : undefined} total={active ? outline.length : undefined} outline={renderOutline()}>
        <PageTitle eyebrow={current?.module_title ?? (active ? "Course room" : "Staff preview")} title={lesson.title} description={lesson.summary} />
        <div className="lesson-meta"><Status tone={current?.completed?"positive":"neutral"}>{current?.completed?"Completed":lesson.kind.replaceAll("_"," ")}</Status>{!!current?.duration_minutes && <span>{current.duration_minutes} min</span>}{!active && <Status>Staff preview</Status>}</div>
        {stream && <BunnyPlayer lesson={id} enrolment={active?.id} position={current?.position_seconds ?? 0} title={lesson.title} />}
        <LessonProgress lesson={id} enrolment={active?.id} position={current?.position_seconds ?? 0}
          completed={current?.completed ?? false} hasMedia={!stream && !!media.data} />
        {(lesson.kind === "video" || lesson.kind === "recording") && !media.data && !stream && !availableRecordings.length && <Panel className="content-panel"><p>Video has not been attached yet.</p></Panel>}
        {lesson.body && <Panel className="content-panel lesson-reading"><SectionTitle title="Lesson content" /><p className="curriculum-reading">{lesson.body}</p></Panel>}
        {!!learnerSessions.length && <Panel className="content-panel"><SectionTitle title="Live sessions" />
          {learnerSessions.map((session) => <div key={session.id} className="editor-row"><strong>{session.title}</strong><span>{format.format(new Date(session.starts_at))}</span>
            {session.description && <p>{session.description}</p>}
            {session.cancelled_at ? <Status>Cancelled</Status> : session.join_enabled && session.has_attendee_link && joinWindow(session.starts_at,session.ends_at,now) &&
              <a className="text-link" rel="noreferrer" href={`/api/zoom/join/${session.id}`}>Join live class</a>}
          </div>)}
        </Panel>}
        {!!availableRecordings.length && <Panel className="content-panel"><SectionTitle title="Class recordings" />
          <ul>{availableRecordings.map(row=><li key={row.id}><Link className="text-link" href={`/student/recordings/${row.id}`}>{row.title}</Link></li>)}</ul>
        </Panel>}
        {resources.data?.some((resource) => !resource.assignment_id) && <Panel className="content-panel"><SectionTitle title="Supporting materials" />
          <ul>{resources.data.filter((resource) => !resource.assignment_id).map((resource) => <li key={resource.id}><a href={`/api/resources/${resource.id}`} className="text-link">{resource.title}</a></li>)}</ul>
        </Panel>}
        {quiz.map((item) => <LearnerQuiz key={item.id} client={client} assessment={item} lesson={id} enrolment={active?.id} />)}
        {tasks.map((item) => <LearnerAssignment key={item.id} client={client} assignment={item} lesson={id} enrolment={active?.id}
          materials={resources.data?.filter((file) => file.assignment_id === item.id) ?? []} deadline={deadlines?.find((deadline) => deadline.assignment_id === item.id)?.due_at ?? item.due_at ?? undefined} formatter={format} />)}
        {(prev || next) && <nav className="editor-row" aria-label="Lesson navigation">
          {prev && <ButtonLink href={lessonHref(prev.lesson_id)} tone="secondary">Previous lesson</ButtonLink>}
          {next && <ButtonLink href={lessonHref(next.lesson_id)}>Next lesson</ButtonLink>}
        </nav>}
  </Classroom>;
}

type Client = Awaited<ReturnType<typeof requireIdentity>>["client"];

async function LearnerQuiz({ client, assessment, lesson, enrolment }: {
  client: Client; assessment: { id: string; title: string; instructions: string; max_attempts: number | null; pass_percent: number; due_at: string | null; time_limit_minutes: number | null };
  lesson: string; enrolment?: string;
}) {
  const [questions, attempts] = await Promise.all([
    client.from("quiz_questions").select("id,prompt,kind,quiz_options(id,label,position)").eq("assessment_id", assessment.id).order("position"),
    enrolment ? client.from("quiz_attempts").select("id,attempt_number,status,expires_at").eq("assessment_id", assessment.id).eq("enrolment_id", enrolment).order("attempt_number", { ascending: false }).limit(1)
      : { data: [] },
  ]);
  const latest = attempts.data?.[0];
  const { data: grade } = latest ? await client.from("grades").select("score_percent,feedback").eq("quiz_attempt_id", latest.id).maybeSingle() : { data: null };
  const now = new Date().getTime();
  const withinDeadline = !assessment.due_at || Date.parse(assessment.due_at) > now;
  const active = latest?.status === "draft" && (!latest.expires_at || Date.parse(latest.expires_at) > now);
  const canStart = enrolment && withinDeadline && !!questions.data?.length
    && (!assessment.max_attempts || (latest?.attempt_number ?? 0) < assessment.max_attempts);
  const identifiers = <>
    <input type="hidden" name="kind" value="quiz" /><input type="hidden" name="work" value={assessment.id} />
    <input type="hidden" name="enrolment" value={enrolment} /><input type="hidden" name="lesson" value={lesson} />
  </>;
  const questionFields = (questions.data ?? []).map((question,index) => <fieldset key={question.id} className="editor-fieldset assessment-question">
    <legend><span>Question {index + 1}</span> {question.prompt}</legend>
    {["short", "written", "case_study"].includes(question.kind) ? <label className="field"><span>Your answer</span>
      <textarea name={`written-${question.id}`} maxLength={question.kind === "short" ? 1000 : 10000} required rows={question.kind === "short" ? 2 : 6} /></label> :
      [...question.quiz_options].sort((a,b) => a.position-b.position).map((option) => <label key={option.id}>
      <input type={question.kind === "multiple" ? "checkbox" : "radio"} name={`answer-${question.id}`} value={option.id} required={question.kind !== "multiple"} />{option.label}
    </label>)}
  </fieldset>);
  return <Panel className="content-panel"><SectionTitle title={assessment.title} /><p className="curriculum-reading">{assessment.instructions}</p>
    <div className="lesson-meta"><span>{questions.data?.length ?? 0} questions</span><span>Pass mark {assessment.pass_percent}%</span><span>{assessment.max_attempts ? `Attempt ${latest?.attempt_number ?? 0} of ${assessment.max_attempts}` : "Unlimited attempts"}</span></div>
    {grade && <p role="status">Latest score {grade.score_percent}%. {grade.feedback}</p>}
    {assessment.time_limit_minutes && <p>Time limit {assessment.time_limit_minutes} minutes</p>}
    {assessment.due_at && <p>Due {new Date(assessment.due_at).toISOString().slice(0,16).replace("T", " ")} UTC</p>}
    {latest?.status === "submitted" && <Status>Awaiting instructor marking</Status>}
    {enrolment && active && withinDeadline ? <ActionForm action={submitWork} label="Submit assessment">
      {identifiers}<input type="hidden" name="attempt" value={latest.id} />
      {latest.expires_at && <p>Submit by {new Date(latest.expires_at).toISOString().slice(0,19).replace("T", " ")} UTC</p>}
      {questionFields}
    </ActionForm> : canStart ? <ActionForm action={startAssessment} label="Start assessment">{identifiers}</ActionForm>
      : !enrolment ? <div className="content-flow">{questionFields}</div> : <p>{withinDeadline ? "No further attempts available." : "Assessment closed."}</p>}

  </Panel>;
}

async function LearnerAssignment({ client, assignment, lesson, enrolment, deadline, formatter, materials }: {
  client: Client; assignment: { id: string; title: string; instructions: string; rubric: string; allow_zip: boolean }; lesson: string; enrolment?: string;
  materials: { id: string; title: string }[]; deadline?: string; formatter: Intl.DateTimeFormat;
}) {
  const { data: submitted } = enrolment ? await client.from("assignment_submissions").select("id,status,resubmit_until,resubmit_feedback,grades(score_percent,feedback),submission_files(id,original_name,cleared_for_download)")
    .eq("assignment_id", assignment.id).eq("enrolment_id", enrolment).order("attempt_number", { ascending: false }).limit(1).maybeSingle() : { data: null };
  const effectiveDeadline = submitted?.resubmit_until ?? deadline;
  const due = effectiveDeadline ? new Date(effectiveDeadline) : null;
  const canSubmit = enrolment && (!submitted || submitted.status === "draft" || submitted.resubmit_until) && (!due || due.getTime() > new Date().getTime());
  return <Panel className="content-panel"><SectionTitle title={assignment.title} />
    <p className="curriculum-reading">{assignment.instructions}</p>
    {due && <p>Due {formatter.format(due)}</p>}
    {!!materials.length && <><h3>Supporting documents</h3><ul>{materials.map((file) =>
      <li key={file.id}><a href={`/api/resources/${file.id}`} className="text-link">Download {file.title}</a></li>)}</ul></>}
    {assignment.rubric && <><h3>Grading rubric</h3><p className="curriculum-reading">{assignment.rubric}</p></>}
    {submitted && submitted.status !== "draft" && <Status tone="positive">{submitted.status === "graded" ? "Graded" : "Submitted"}</Status>}
    {submitted?.grades && <p>Score {submitted.grades.score_percent}%. {submitted.grades.feedback}</p>}
    {submitted?.resubmit_feedback && <p className="curriculum-reading">Resubmission requested. {submitted.resubmit_feedback}</p>}
    {submitted?.submission_files.map((file) => file.cleared_for_download ?
      <p key={file.id}><a className="text-link" href={`/api/submission-files/${file.id}`}>{file.original_name}</a></p> :
      <p key={file.id}>Attachment quarantined pending screening.</p>)}
    {canSubmit ?
      <ActionForm action={submitWork} label="Submit assignment">
        <input type="hidden" name="kind" value="assignment" /><input type="hidden" name="work" value={assignment.id} />
        <input type="hidden" name="enrolment" value={enrolment} /><input type="hidden" name="lesson" value={lesson} />
        <label className="field"><span>Your response</span><textarea name="response" rows={5} maxLength={20000} /></label>
        <label className="field submission-drop"><span>Attachment (up to 3 MB)</span><input type="file" name="attachment"
          accept={`.pdf,.docx,.xlsx,.csv,.sql,.pbix,.png,.jpg,.jpeg,.webp${assignment.allow_zip ? ",.zip" : ""}`} /></label>
      </ActionForm> : null}
  </Panel>;
}
