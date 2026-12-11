import { rescanAssignmentFile, reviewLearningWork } from "@/features/curriculum/actions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { validUuid } from "@/features/auth/policy";
import { CalendarClock, ClipboardCheck, GraduationCap, LibraryBig, Megaphone, UsersRound, Video } from "lucide-react";
import { requireIdentity } from "@/features/auth/identity";
import { publishGrade } from "@/features/dashboard/actions";
import { label, pageNumber, queryValue, timeFormatter, type Query } from "@/features/dashboard/format";
import { ActionForm } from "./auth-forms";
import { DashboardEmpty, DashboardList, DashboardPanel, DashboardStatus, Pagination } from "./dashboard";
import { EditorDetails } from "./curriculum-form";
import { Button, ButtonLink, DataTable, Field, PageTitle, Progress } from "./ui";

const none = { data: [], error: null, count: 0 };

export async function MemberInstructor({ query, reviewing = false }: { query: Query; reviewing?: boolean }) {
  const { client, id } = await requireIdentity(reviewing ? "admin" : "instructor");
  const view = reviewing ? "" : queryValue(query,"view");
  const workStatus=queryValue(query,"work_status");
  const requestedCohort = queryValue(query, "cohort");
  const requestedCourse = queryValue(query, "course");
  if (reviewing && !validUuid(requestedCohort) && !validUuid(requestedCourse)) notFound();
  const [assignments, courseAssignments, programmeAssignments, profile] = await Promise.all([
    reviewing ? none : client.from("cohort_instructors").select("cohort_id,cohorts(id,name,status,course_id)").eq("instructor_id", id),
    reviewing ? none : client.from("course_instructors").select("course_id").eq("instructor_id", id),
    reviewing ? none : client.from("programme_instructors").select("programme_id,programmes(title)").eq("instructor_id", id),
    client.from("profiles").select("time_zone").eq("id", id).single(),
  ]);
  if ([assignments, courseAssignments, programmeAssignments, profile].some((result) => result.error)) throw new Error("Teaching assignments unavailable");
  const review = reviewing && validUuid(requestedCohort) ? await client.from("cohorts").select("id,name,status,course_id").eq("id", requestedCohort).maybeSingle() : null;
  if (review?.error) throw new Error("Cohort unavailable");
  if (reviewing && validUuid(requestedCohort) && !review?.data) notFound();
  const cohorts = review?.data ? [review.data] : (assignments.data ?? []).flatMap((entry) => entry.cohorts ? [entry.cohorts] : [])
    .sort((first, second) => first.name.localeCompare(second.name));

  const rosterPage = pageNumber(queryValue(query, "roster"));
  const workPage = pageNumber(queryValue(query, "work"));
  const now = new Date().toISOString();
  const date = timeFormatter(profile.data?.time_zone);
  const zone = date.resolvedOptions().timeZone;
  const programmeIds = (programmeAssignments.data ?? []).map((entry) => entry.programme_id);
  const programmeCourses = programmeIds.length ? await client.from("programme_courses").select("course_id").in("programme_id", programmeIds) : none;
  if (programmeCourses.error) throw new Error("Programme courses unavailable");
  const directIds = [...new Set([...(courseAssignments.data ?? []), ...(programmeCourses.data ?? [])].map((row) => row.course_id))];
  const courseIds = [...new Set([...cohorts.map((row) => row.course_id), ...directIds, ...(reviewing && validUuid(requestedCourse) ? [requestedCourse] : [])])];
  const courses = courseIds.length ? await client.from("courses").select("id,title,status").in("id", courseIds).order("title") : none;
  if (courses.error) throw new Error("Assigned courses unavailable");
  const selfPaced = courses.data?.find((row) => row.id === requestedCourse && (reviewing || directIds.includes(row.id)));
  if (reviewing && !review && !selfPaced) notFound();
  const cohort = selfPaced ? undefined : cohorts.find((item) => item.id === requestedCohort) ?? cohorts[0];
  const target = selfPaced?.id ?? cohort?.id;
  const reviewTitle = cohort?.name ?? selfPaced?.title;
  const workQuery = client.from("assignment_submissions").select(
    "id,status,notes,submitted_at,assignments(title,rubric),resubmit_until,resubmit_feedback,grades(score_percent,feedback),enrolments!inner(cohort_id,profiles!student_id(display_name)),submission_files(id,original_name,cleared_for_download)",
    { count: "exact" },
  ).in("status", ["submitted", "graded"]).order("status", { ascending: false })
    .order("submitted_at", { ascending: false }).order("id").range((workPage - 1) * 20, workPage * 20 - 1);
  if (["submitted","graded"].includes(workStatus)) workQuery.eq("status",workStatus as "submitted" | "graded");
  const quizQuery = client.from("quiz_attempts")
    .select("id,assessment_id,written_answers,assessments(title,quiz_questions(id,prompt,points,kind)),enrolments!inner(cohort_id,profiles!student_id(display_name))", { count: "exact" })
    .eq("status", "submitted").order("submitted_at").order("id").range((pageNumber(queryValue(query, "quiz")) - 1) * 20, pageNumber(queryValue(query, "quiz")) * 20 - 1);
  const [roster, schedule, work, announcements, recordings, classSessions, quizzes] = await Promise.all([
    target ? client.rpc("lms_dashboard_roster", { target, page_number: rosterPage, self_paced: !!selfPaced }) : none,
    cohort ? client.from("cohort_schedule_items").select("id,title,status,starts_at,ends_at,cancelled_at").eq("cohort_id", cohort.id)
      .in("kind", ["session", "workshop"]).is("cancelled_at",null).or(`starts_at.gte.${now},ends_at.gte.${now}`).order("starts_at").limit(8) : none,
    selfPaced ? workQuery.eq("course_id", selfPaced.id).is("enrolments.cohort_id", null)
      : cohort ? workQuery.eq("enrolments.cohort_id", cohort.id) : none,
    cohort ? client.from("announcements").select("id,title,body,status,publishes_at").eq("cohort_id", cohort.id)
      .order("updated_at", { ascending: false }).limit(8) : none,
    cohort ? client.from("zoom_recordings").select("id,status,released_at,live_classes!inner(cohort_id,schedule_item_id)")
      .eq("live_classes.cohort_id", cohort.id).order("created_at", { ascending: false }).limit(8) : none,
    cohort ? client.from("cohort_schedule_items").select("id,title").eq("cohort_id", cohort.id).order("starts_at", { ascending: false }).limit(100) : none,
    selfPaced ? quizQuery.eq("course_id", selfPaced.id).is("enrolments.cohort_id", null) : cohort ? quizQuery.eq("enrolments.cohort_id", cohort.id) : none,
  ]);
  if ([roster, schedule, work, announcements, recordings, classSessions].some((result) => result.error)) {
    throw new Error("Cohort records unavailable");
  }
  const courseEditor = cohort ? `/curriculum?course=${cohort.course_id}` : "/curriculum";
  const cohortEditor = cohort ? `${courseEditor}&cohort=${cohort.id}` : courseEditor;
  const linkPage = (name: "roster" | "work" | "quiz", page: number) => {
    const params = new URLSearchParams({ roster: String(rosterPage), work: String(workPage) });
    if (cohort) params.set("cohort", cohort.id);
    if(view)params.set("view",view);
    if(workStatus)params.set("work_status",workStatus);
    if (selfPaced) params.set("course", selfPaced.id);
    params.set(name, String(page));
    return `${reviewing ? "/admin/review" : "/instructor"}?${params}#${name}`;
  };
  return <div className="dashboard-live content-flow">
    <PageTitle eyebrow={reviewing ? "Operations workspace" : "Teaching workspace"} title={reviewing ? cohort?.name ?? selfPaced?.title ?? "Learning review" : view==="grading" ? "Assignment grading" : view==="marking" ? "Assessment marking" : view==="roster" ? "Learner roster" : "Instructor dashboard"}
      description={reviewing ? "Review course progress and learner work." : "Your cohorts, assessment queue and class schedule."}>
      <ButtonLink href={reviewing ? "/admin?section=cohorts" : "/curriculum"} tone="secondary">{reviewing ? "Back to cohorts" : "Curriculum editor"}</ButtonLink>
    </PageTitle>
    {!reviewing && !view && <div className="dashboard-panels">
      <DashboardPanel title="Assigned programmes and courses" icon={LibraryBig}>
        {programmeAssignments.data?.length ? <DashboardList items={programmeAssignments.data.map((row) => ({
          key: row.programme_id, title: row.programmes?.title ?? "Assigned programme",
        }))} /> : null}
        {courses.data?.length ? <DashboardList items={courses.data.map((row) => ({ key: row.id, title: row.title,
          detail: label(row.status), action: <div className="dashboard-action-list"><Link className="text-link" href={`/curriculum?course=${row.id}`}>Manage lessons</Link>
          {directIds.includes(row.id) && <Link className="text-link" href={`/instructor?course=${row.id}`}>Review self-paced learning</Link>}</div> }))} />
          : <DashboardEmpty>No courses assigned</DashboardEmpty>}
      </DashboardPanel>
      <DashboardPanel title="Assigned cohorts" icon={GraduationCap}>
        {cohorts.length ? <form method="get" action="/instructor" className="dashboard-filter">{view && <input type="hidden" name="view" value={view}/>}
          <div className="field"><label htmlFor="instructor-cohort">Cohort</label>
            <select name="cohort" id="instructor-cohort" defaultValue={cohort?.id}>
              {cohorts.map((row) => <option key={row.id} value={row.id}>{row.name} · {courses.data?.find((course) => course.id === row.course_id)?.title ?? label(row.status)}</option>)}
            </select>
          </div><Button type="submit" tone="secondary">Open cohort</Button>
        </form> : <DashboardEmpty>No cohorts assigned</DashboardEmpty>}
        {cohort && <Link className="text-link" href={cohortEditor}>Manage {cohort.name}</Link>}
      </DashboardPanel>
    </div>}
    {!reviewing && view && <section className="panel content-panel grading-selector" aria-label="Choose teaching assignment">
      {cohorts.length>0 && <form className="dashboard-filter" method="get" action="/instructor"><input type="hidden" name="view" value={view}/>
        <label className="field"><span>Cohort</span><select name="cohort" defaultValue={cohort?.id ?? ""}><option value="" disabled>Choose a cohort</option>{cohorts.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label><Button type="submit" tone="secondary">Open</Button>
      </form>}
      {!!directIds.length && <form className="dashboard-filter" method="get" action="/instructor"><input type="hidden" name="view" value={view}/>
        <label className="field"><span>Self-paced course</span><select name="course" defaultValue={selfPaced?.id ?? ""}><option value="" disabled>Select course</option>{(courses.data ?? []).filter(row=>directIds.includes(row.id)).map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label><Button type="submit" tone="secondary">Open</Button>
      </form>}
    </section>}
    {target && <>
      {!reviewing && !view && <div className="teaching-action-bar"><Link className="button button--secondary" href={`/instructor?${new URLSearchParams({...cohort?{cohort:cohort.id}:{},...selfPaced?{course:selfPaced.id}:{},view:"grading"})}`}>Assignment grading</Link><Link className="button button--secondary" href={`/instructor?${new URLSearchParams({...cohort?{cohort:cohort.id}:{},...selfPaced?{course:selfPaced.id}:{},view:"marking"})}`}>Assessment marking</Link></div>}
      {(!view || view==="roster") && <div id="roster"><DashboardPanel title="Learners and course progress" icon={UsersRound}>
        {!reviewing && reviewTitle && <p><strong>{reviewTitle}</strong>{selfPaced ? " · Self-paced learning" : ""}</p>}
        <p className="muted">Progress covers all currently published lessons, including upcoming releases.</p>
        <DataTable caption={`Progress for ${cohort?.name ?? selfPaced?.title}`} columns={["Learner", "Enrolment", "Published lessons completed"]}
          rows={(roster.data ?? []).filter((row) => row.id).map((row) => ({ key: row.id, cells: [
            row.student_name, <DashboardStatus key="status" value={row.status} />,
            <span className="dashboard-progress" key="progress"><Progress label={`Progress for ${row.student_name}`}
              value={row.published ? Math.round(row.completed * 100 / row.published) : 0} />{row.completed} of {row.published}</span>,
          ] }))} />
        <Pagination page={rosterPage} total={roster.data?.[0]?.total ?? 0} href={(page) => linkPage("roster", page)} />
      </DashboardPanel></div>}
      {!view && cohort && <div className="dashboard-panels">
        <DashboardPanel title="Upcoming classes" icon={CalendarClock} action={<Link className="text-link" href={cohortEditor}>Schedule</Link>}>
          {schedule.data?.length ? <DashboardList items={schedule.data.map((row) => ({ key: row.id, title: row.title,
            detail: `${date.format(new Date(row.starts_at))} (${zone}) · ${label(row.status)}`,
            action:<Link className="text-link" href={cohortEditor}>Manage class</Link> }))} />
            : <DashboardEmpty>No upcoming classes</DashboardEmpty>}
        </DashboardPanel>
        <DashboardPanel title="Cohort announcements" icon={Megaphone} action={<Link className="text-link" href={cohortEditor}>Manage</Link>}>
          {announcements.data?.length ? <DashboardList items={announcements.data.map((row) => ({ key: row.id, title: row.title,
            detail: row.body, action: <DashboardStatus value={row.status} /> }))} /> : <DashboardEmpty>No cohort announcements</DashboardEmpty>}
        </DashboardPanel>
      </div>}
      {(!view || view==="grading") && <div id="work" className="grading-workspace"><DashboardPanel title="Assignment submissions" icon={ClipboardCheck}>
        <form method="get" className="dashboard-filter" action={reviewing?"/admin/review":"/instructor"}>
          {cohort && <input type="hidden" name="cohort" value={cohort.id}/>}
          {selfPaced && <input type="hidden" name="course" value={selfPaced.id}/>}
          {view && <input type="hidden" name="view" value={view}/>}
          <label className="field"><span>Submission status</span><select name="work_status" defaultValue={workStatus}><option value="">All submitted work</option><option value="submitted">Awaiting grading</option><option value="graded">Graded</option></select></label>
          <Button type="submit" tone="secondary">Filter</Button>
        </form>
        {work.data?.length ? work.data.map((row) => <EditorDetails key={row.id}
          title={`${row.assignments?.title ?? "Assignment"} · ${row.enrolments?.profiles?.display_name || "Unnamed learner"} · ${label(row.status)}`}>
          {row.submitted_at && <p>{date.format(new Date(row.submitted_at))} ({zone})</p>}
          {row.assignments?.rubric && <p className="curriculum-reading">Rubric: {row.assignments.rubric}</p>}
          {row.resubmit_until && <p>Revisions due {date.format(new Date(row.resubmit_until))} ({zone})</p>}
          {row.notes && <p className="curriculum-reading">{row.notes}</p>}
          {row.submission_files.map((file) => file.cleared_for_download
            ? <p key={file.id}><a href={`/api/submission-files/${file.id}`} className="text-link">Download {file.original_name}</a></p>
            : <div key={file.id}><p>{file.original_name} is quarantined.</p>
              <ActionForm action={rescanAssignmentFile} label="Run safety screening">
                <input type="hidden" name="target" value={file.id} />
              </ActionForm>
            </div>)}
          <ActionForm action={publishGrade} label="Publish grade and feedback">
            <input type="hidden" name="submission" value={row.id} />
            <Field id={`score-${row.id}`} name="score" label="Score (%)" type="number" min={0} max={100} step={0.01}
              defaultValue={row.grades?.score_percent} required />
            <div className="field"><label htmlFor={`feedback-${row.id}`}>Feedback for learner</label>
              <textarea name="feedback" id={`feedback-${row.id}`} maxLength={6000} rows={4} defaultValue={row.grades?.feedback} /></div>
          </ActionForm>
          <ActionForm action={reviewLearningWork} label="Request resubmission">
            <input type="hidden" name="operation" value="resubmit" /><input type="hidden" name="target" value={row.id} />
            <label className="field"><span>New deadline (UTC)</span><input name="deadline" type="datetime-local" required /></label>
            <label className="field"><span>Revisions requested</span><textarea name="feedback" required maxLength={6000} /></label>
          </ActionForm>
        </EditorDetails>) : <DashboardEmpty>No submissions on this page</DashboardEmpty>}
        <Pagination page={workPage} total={work.count ?? 0} href={(page) => linkPage("work", page)} />
      </DashboardPanel></div>}
      {(!view || view==="marking") && <div id="quiz"><DashboardPanel title="Assessments awaiting marking" icon={ClipboardCheck}>
        {quizzes.error ? <p role="alert">Assessment review is unavailable.</p> : quizzes.data?.length ? quizzes.data.map((row) => {
          const answers = row.written_answers && typeof row.written_answers === "object" && !Array.isArray(row.written_answers)
            ? row.written_answers : {};
          return <EditorDetails key={row.id} title={`${row.assessments?.title ?? "Assessment"} · ${row.enrolments?.profiles?.display_name || "Unnamed learner"}`}>
            <ActionForm action={reviewLearningWork} label="Publish assessment grade">
              <input type="hidden" name="operation" value="grade_quiz" /><input type="hidden" name="target" value={row.id} />
              {row.assessments?.quiz_questions.filter(({ id }) => typeof answers[id] === "string").map((question) =>
                <fieldset className="editor-fieldset" key={question.id}><legend>{question.prompt}</legend>
                  <p className="curriculum-reading">{String(answers[question.id])}</p>
                  <label className="field"><span>Points (out of {question.points})</span>
                    <input name={question.id} type="number" min={0} max={question.points} required /></label>
                </fieldset>)}
              <label className="field"><span>Feedback</span><textarea name="feedback" maxLength={6000} /></label>
            </ActionForm>
          </EditorDetails>;
        }) : <DashboardEmpty>No assessments awaiting marking</DashboardEmpty>}
        <Pagination page={pageNumber(queryValue(query, "quiz"))} total={quizzes.count ?? 0} href={(page) => linkPage("quiz", page)} />
      </DashboardPanel></div>}
      {!view && cohort && <DashboardPanel title="Class recordings" icon={Video} action={<Link className="text-link" href={courseEditor}>Manage recorded lessons</Link>}>
        <p>Upload a recording in the curriculum editor and publish it as a recorded class lesson. Automated Zoom imports await provider integration.</p>
        {recordings.data?.length ? <DashboardList items={recordings.data.map((row) => ({ key: row.id,
          title: classSessions.data?.find((item) => item.id === row.live_classes?.schedule_item_id)?.title ?? "Zoom recording",
          detail: row.released_at ? `Released ${date.format(new Date(row.released_at))}` : "Release pending",
          action: <DashboardStatus value={row.status} /> }))} /> : <DashboardEmpty>No Zoom recordings on record</DashboardEmpty>}
      </DashboardPanel>}
    </>}
  </div>;
}
