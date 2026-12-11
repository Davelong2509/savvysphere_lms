import { joinWindow } from "@/features/zoom/policy";
import { learningWhatsApp } from "@/features/communications/support";
import Link from "next/link";
import { CourseArtwork } from "./course-artwork";
import {
  ArrowUpRight, Award, BookOpenCheck, CalendarDays, ClipboardList, FileDown,
  History, LifeBuoy, Megaphone, ReceiptText, Route,
} from "lucide-react";
import { requireIdentity } from "@/features/auth/identity";
import { label, money, safeSupportUrl, timeFormatter } from "@/features/dashboard/format";
import { academyWebsite } from "@/features/preview/data";
import { DashboardEmpty, DashboardList, DashboardPanel, DashboardStatus } from "./dashboard";
import { Button, ButtonLink, PageTitle, Progress, Status } from "./ui";

const none = { data: [], error: null };

export async function StudentDashboard({ selected, view = "" }: { selected: string; view?: string }) {
  const user = await requireIdentity("student");
  const { client, id } = user;
  const now = new Date().toISOString();
  const [profile, enrolments, orders, support] = await Promise.all([
    client.from("profiles").select("display_name,time_zone").eq("id", id).single(),
    client.from("enrolments").select("id,course_id,cohort_id,mode,status,created_at,order_id,cohorts(name),access_entitlements(status,starts_at,expires_at)")
      .eq("student_id", id).order("created_at", { ascending: false }).order("id"),
    client.from("orders").select("id,reference,created_at,status,currency,total_minor,payments(id,status,currency,amount_minor)")
      .eq("student_id", id).order("created_at", { ascending: false }).limit(12),
    client.rpc("lms_dashboard_support_url"),
  ]);
  if ([profile, enrolments, orders, support].some((result) => result.error)) throw new Error("Student dashboard unavailable");
  const memberships = enrolments.data ?? [];
  const current = memberships.find((item) => item.id === selected)
    ?? memberships.find((item) => item.status === "approved" && item.access_entitlements?.status === "active"
      && item.access_entitlements.starts_at <= now && (!item.access_entitlements.expires_at || item.access_entitlements.expires_at > now))
    ?? memberships[0];
  const cohort = current?.cohort_id;
  const time = timeFormatter(profile.data?.time_zone);
  const date = (value: string) => time.format(new Date(value));
  const zone = time.resolvedOptions().timeZone;
  const courseIds = [...new Set(memberships.map((item) => item.course_id))];
  const [paths, programmes, courses, events, deadlines, attempts, assignments, certificates, announcements] = await Promise.all([
    current ? client.rpc("lms_learning_path", { current_enrolment: current.id }) : none,
    courseIds.length ? client.from("programme_courses").select("course_id,programmes(id,title,status,cover_key)").in("course_id", courseIds) : none,
    courseIds.length ? client.from("courses").select("id,title").in("id", courseIds) : none,
    cohort ? client.from("cohort_schedule_items").select("id,title,starts_at,ends_at,join_enabled,has_attendee_link,cancelled_at")
      .eq("cohort_id", cohort).eq("status", "published").is("cancelled_at",null).in("kind", ["session", "workshop"])
      .or(`starts_at.gte.${now},ends_at.gte.${now}`).order("starts_at").limit(8) : none,
    cohort ? client.from("cohort_assignment_deadlines").select("assignment_id,due_at,assignments(title,lesson_id)")
      .eq("cohort_id", cohort).gte("due_at", now).order("due_at").limit(16) : none,
    current ? client.from("quiz_attempts").select("id,status,submitted_at,assessments(title),grades(score_percent,feedback,published_at)")
      .eq("enrolment_id", current.id).neq("status", "draft").order("submitted_at", { ascending: false }).limit(10) : none,
    current ? client.from("assignment_submissions").select("id,status,submitted_at,assignments(title,lesson_id),grades(score_percent,feedback,published_at)")
      .eq("enrolment_id", current.id).neq("status", "draft").order("submitted_at", { ascending: false }).limit(10) : none,
    memberships.length ? client.from("certificates").select("id,course_title,issued_at,revoked_at")
      .in("enrolment_id", memberships.map((item) => item.id)).order("issued_at", { ascending: false }).limit(12) : none,
    client.from("announcements").select("id,title,body,publishes_at").eq("status", "published").lte("publishes_at", now)
      .or(cohort ? `cohort_id.is.null,cohort_id.eq.${cohort}` : "cohort_id.is.null")
      .order("publishes_at", { ascending: false }).limit(8),
  ]);
  if ([paths, programmes, courses, events, deadlines, attempts, assignments, certificates, announcements].some((result) => result.error)) {
    throw new Error("Learning records unavailable");
  }
  const programmeProgress = current ? await client.rpc("lms_programme_completion", { current_enrolment: current.id }).maybeSingle() : null;
  if (programmeProgress?.error) throw new Error("Programme progress unavailable");
  const overall = programmeProgress?.data;
  const curriculum = paths.data ?? [];
  const available = curriculum.filter((item) => item.available);
  const currentLesson = (lesson: string) => `/learn/${lesson}?enrolment=${current?.id}`;
  const recent = available.filter((item) => item.last_opened)
    .sort((a, b) => Date.parse(b.last_opened) - Date.parse(a.last_opened));
  const resume = recent.find((item) => !item.completed) ?? available.find((item) => !item.completed) ?? recent[0] ?? available[0];
  const completed = curriculum.filter((item) => item.completed).length;
  const visible = new Set(available.map((item) => item.lesson_id));
  const due = (deadlines.data ?? []).filter((item) => item.assignments && visible.has(item.assignments.lesson_id));
  const titleFor = (membership: (typeof memberships)[number]) => {
    const names = (programmes.data ?? []).flatMap((entry) =>
      entry.course_id === membership.course_id && entry.programmes?.status === "published" ? [entry.programmes.title] : []);
    const course = courses.data?.find((entry) => entry.id === membership.course_id)?.title ?? "Course enrolment";
    return names.length ? `${course} · ${[...new Set(names)].sort().join(", ")}` : course;
  };
  const resources = current && visible.size ? await client.from("learning_resources").select("id,title,lesson_id,lessons!inner(course_id,title)")
    .eq("lessons.course_id", current.course_id).eq("status", "published").order("title").limit(100) : none;
  if (resources.error) throw new Error("Learning resources unavailable");
  const material = (resources.data ?? []).filter((item) => visible.has(item.lesson_id));
  const learningHistory = [
    ...(attempts.data ?? []).map((row) => ({ ...row, title: row.assessments?.title ?? "Assessment", kind: "Assessment" })),
    ...(assignments.data ?? []).map((row) => ({ ...row, title: row.assignments?.title ?? "Assignment", kind: "Assignment" })),
  ].sort((a, b) => Date.parse(b.submitted_at ?? "") - Date.parse(a.submitted_at ?? ""));
  const checkoutLinks = orders.data?.length ? await client.rpc("lms_checkout_order_links", {
    purchase_references: orders.data.map((order) => order.reference),
  }) : none;
  if (checkoutLinks.error) throw new Error("Order history links unavailable");
  const checkoutReferences = new Set(checkoutLinks.data?.map((order) => order.reference));
  const programmesForCourse = (programmes.data ?? []).filter((entry) => entry.course_id === current?.course_id && entry.programmes?.status === "published");
  const coverProgramme=programmesForCourse.find(entry=>entry.programmes?.cover_key)?.programmes;
  const whatsapp = await learningWhatsApp(programmesForCourse.length === 1 ? programmesForCourse[0]?.programmes?.id : undefined);
  const supportHref = safeSupportUrl(support.data) ?? academyWebsite;
  const programmesPanel = (
      <DashboardPanel title="Enrolled programmes" icon={Route} action={<Link href="/student/courses" className="text-link">My learning</Link>}>
        {memberships.length ? <DashboardList items={memberships.map((row) => ({ key: row.id,
          title: <Link href={`/student?enrolment=${row.id}`} className="text-link">{titleFor(row)}</Link>,
          detail: `${row.cohorts?.name ?? label(row.mode)} · Enrolled ${date(row.created_at)}`,
          action: <DashboardStatus value={row.status} /> }))} /> : <DashboardEmpty>No enrolments yet</DashboardEmpty>}
      </DashboardPanel>
  );
  const recentPanel = (
      <DashboardPanel title="Recently accessed" icon={History}>
        {recent.length ? <DashboardList items={recent.slice(0, 5).map((item) => ({ key: item.lesson_id,
          title: <Link href={currentLesson(item.lesson_id)} className="text-link">{item.lesson_title}</Link>, detail: date(item.last_opened) }))} />
          : <DashboardEmpty>No lessons opened yet</DashboardEmpty>}
      </DashboardPanel>
  );
  const feedbackPanel = (
      <DashboardPanel title="Results and feedback" icon={BookOpenCheck}>
        {learningHistory.length ? <DashboardList items={learningHistory.map((row) => {
          const grade = row.grades?.published_at && row.grades.published_at <= now ? row.grades : null;
          return { key: row.id, title: row.title, detail: <>{row.kind} · {grade ? `${grade.score_percent}%` : "Awaiting results"}
            {grade?.feedback && <p className="curriculum-reading">{grade.feedback}</p>}</> };
        })} /> : <DashboardEmpty>No submitted work yet</DashboardEmpty>}
      </DashboardPanel>
  );
  const resourcePanel = (
      <DashboardPanel title="Learning resources" icon={FileDown} action={<Link className="text-link" href="/student/resources">Library</Link>}>
        {material.length ? <DashboardList items={material.slice(0, 8).map((item) => ({ key: item.id, title: item.title,
          detail: item.lessons?.title,
          action: <a className="text-link" href={`/api/resources/${item.id}`}>Download<span className="sr-only"> {item.title}</span></a> }))} />
          : <DashboardEmpty>No resources available</DashboardEmpty>}
      </DashboardPanel>
  );
  const announcementsPanel = (
      <DashboardPanel title="Announcements" icon={Megaphone}>
        {announcements.data?.length ? <DashboardList items={announcements.data.map((item) => ({
          key: item.id, title: item.title, detail: <><small>{item.publishes_at && date(item.publishes_at)}</small><p className="curriculum-reading">{item.body}</p></>,
        }))} /> : <DashboardEmpty>No announcements</DashboardEmpty>}
      </DashboardPanel>
  );
  const certificatesPanel = (
      <DashboardPanel title="Certificates" icon={Award}>
        {certificates.data?.length ? <DashboardList items={certificates.data.map((item) => ({ key: item.id, title: item.course_title,
          detail: item.revoked_at ? "Revoked" : date(item.issued_at),
          action: !item.revoked_at && <Link className="text-link" href={`/student/certificates/${item.id}`}>View <span className="sr-only">{item.course_title} certificate</span></Link> }))} />
          : <DashboardEmpty>No certificates issued yet</DashboardEmpty>}
      </DashboardPanel>
  );
  const paymentsPanel = (
      <DashboardPanel title="Payment history" icon={ReceiptText} action={<Link className="text-link" href="/checkout">Browse programmes</Link>}>
        {orders.data?.length ? <DashboardList items={orders.data.map((item) => ({ key: item.id,
          title: money(item.total_minor, item.currency),
          detail: <><p>{date(item.created_at)} · Order {item.reference}</p>
            {item.payments.map((payment) => <p key={payment.id}>{money(payment.amount_minor, payment.currency)} · {label(payment.status)}</p>)}</>,
          action: <div className="dashboard-action-list"><DashboardStatus value={item.status} />
            {checkoutReferences.has(item.reference) && <Link href={`/payment-confirmation?reference=${item.reference}`} className="text-link">View order</Link>}</div> }))} /> : <DashboardEmpty>No orders on record</DashboardEmpty>}
      </DashboardPanel>
  );
  const supportPanel = (
      <DashboardPanel title="Academy support" icon={LifeBuoy}>
        <p>Get help with your account, enrolment or learning materials.</p>
        {whatsapp && <a className="text-link" href={whatsapp} target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a>}
        <a className="text-link" href={supportHref} rel="noreferrer">Contact the Academy <ArrowUpRight size={15} aria-hidden="true" /></a>
      </DashboardPanel>
  );
  const activityKind = view === "assignments" ? "assignment" : view === "assessments" ? "assessment" : null;
  const [assignmentWork, assessmentWork] = activityKind && current && visible.size ? await Promise.all([
    activityKind === "assignment" ? client.from("assignments").select("id,title,lesson_id,due_at").in("lesson_id",[...visible]).eq("status","published") : none,
    activityKind === "assessment" ? client.from("assessments").select("id,title,lesson_id,due_at").in("lesson_id",[...visible]).eq("status","published") : none
  ]) : [none,none];
  if (assignmentWork.error || assessmentWork.error) throw new Error("Learning activities unavailable");
  const activityRows = [...(assignmentWork.data ?? []), ...(assessmentWork.data ?? [])];
  const switcher = memberships.length > 1 && <form method="get" className="dashboard-filter" action="/student">
    <input type="hidden" name="view" value={view}/><div className="field"><label htmlFor="activity-enrolment">Learning environment</label><select id="activity-enrolment" name="enrolment" defaultValue={current?.id}>{memberships.map(item=><option key={item.id} value={item.id}>{titleFor(item)} · {item.cohorts?.name ?? label(item.mode)}</option>)}</select></div><Button type="submit" tone="secondary">Switch</Button>
  </form>;
  if (activityKind || ["announcements","certificates","payments"].includes(view)) {
    const title = view === "assignments" ? "Assignments" : view === "assessments" ? "Assessments" : view === "certificates" ? "Certificates" : view === "payments" ? "Payment history" : "Announcements";
    return <div className="dashboard-live content-flow"><PageTitle title={title}/>{activityKind && switcher}
      {activityKind && <DashboardPanel title="Available activities" icon={ClipboardList}>
        {activityRows.length ? <DashboardList items={activityRows.map(item=>({key:item.id,title:<Link href={currentLesson(item.lesson_id)}>{item.title}</Link>,detail:(deadlines.data ?? []).find(d=>d.assignment_id===item.id)?.due_at ? date((deadlines.data ?? []).find(d=>d.assignment_id===item.id)!.due_at) : item.due_at ? date(item.due_at) : "Available now", action:<Link href={currentLesson(item.lesson_id)} className="text-link">Open</Link>}))}/> : <DashboardEmpty>No released activities</DashboardEmpty>}
      </DashboardPanel>}
      {activityKind && feedbackPanel}{view==="announcements" && announcementsPanel}{view==="certificates" && certificatesPanel}{view==="payments" && paymentsPanel}
    </div>
  }
  return <div className="dashboard-live student-home content-flow">
    <PageTitle title={`Welcome back${profile.data?.display_name ? `, ${profile.data.display_name.split(/\s+/)[0]}` : ""}.`} description="Your learning, deadlines and next steps."/>
        <div className="dashboard-feature learner-resume"><div className="resume-copy">
      <div className="dashboard-feature-header"><div><p className="eyebrow">Continue learning</p>
        <h2>{current ? titleFor(current) : "Your learning starts here"}</h2></div>
        {current && <Status tone="plum">{current.mode === "self_paced" ? "Self-paced" : "Instructor-led"}</Status>}</div>
      {current ? <>
        {current.cohorts && <p>{current.cohorts.name} · {zone}</p>}
        {curriculum.length ? <div className="dashboard-progress">
          <Progress label="Course progress" value={Math.round(completed * 100 / curriculum.length)} />
          <small>{completed} of {curriculum.length} published lessons completed</small>
        </div> : <p>{label(current.status)} · Lessons will appear when access is active and content is released.</p>}
        {overall && overall.total > curriculum.length && <div className="dashboard-progress">
          <Progress label="Programme completion" value={Math.floor(overall.completed * 100 / overall.total)} />
          <small>{overall.completed} of {overall.total} published lessons completed across {overall.programme_title}</small>
        </div>}
        {resume && <div className="resume-next"><span className="muted">{resume.module_title}{resume.duration_minutes ? ` · ${resume.duration_minutes} min` : ""}</span><h3>{resume.lesson_title}</h3><ButtonLink href={currentLesson(resume.lesson_id)}>Continue learning <ArrowUpRight size={17} aria-hidden="true" /></ButtonLink><Link className="text-link" href={`/student/courses?enrolment=${current.id}`}>View programme</Link></div>}
      </> : <p>Your enrolments will appear here when the Academy assigns them to your account.</p>}
      {memberships.length > 1 && <form method="get" className="dashboard-filter" action="/student">
        <div className="field"><label htmlFor="dashboard-enrolment">Switch learning environment</label>
          <select id="dashboard-enrolment" name="enrolment" defaultValue={current?.id}>
            {memberships.map((item) => <option key={item.id} value={item.id}>{titleFor(item)} · {item.cohorts?.name ?? label(item.mode)}</option>)}
          </select></div><Button type="submit" tone="secondary">Switch</Button>
      </form>}
    </div>{current && <CourseArtwork title={titleFor(current)} cover={coverProgramme ? `/api/curriculum-assets/cover/${coverProgramme.id}`:undefined} className="resume-art"/>}</div>

    <div className="learner-home-grid">
      <div className="content-flow primary-learning">
        {programmesPanel}{recentPanel}{feedbackPanel}
      </div>
      <aside className="content-flow secondary-learning" aria-label="Learning agenda">
      {current?.mode === "instructor_led" && <>
        <DashboardPanel title="Upcoming live classes" icon={CalendarDays} action={<Link href="/student/calendar" className="text-link">Schedule</Link>}>
          {events.data?.length ? <DashboardList items={events.data.map((event) => ({ key: event.id, title: event.title,
            detail: `${date(event.starts_at)} (${zone})`,
            action: event.join_enabled && event.has_attendee_link && joinWindow(event.starts_at,event.ends_at,Date.parse(now)) && <a href={`/api/zoom/join/${event.id}`} className="text-link" rel="noreferrer">Join <span className="sr-only">{event.title}</span></a> }))} />
            : <DashboardEmpty>No upcoming classes</DashboardEmpty>}
        </DashboardPanel>
        <DashboardPanel title="Assignment deadlines" icon={ClipboardList}>
          {due.length ? <DashboardList items={due.map((item) => ({ key: item.assignment_id,
            title: <Link className="text-link" href={currentLesson(item.assignments!.lesson_id)}>{item.assignments!.title}</Link>,
            detail: `${date(item.due_at)} (${zone})` }))} /> : <DashboardEmpty>No upcoming deadlines</DashboardEmpty>}
        </DashboardPanel>
      </>}

        {announcementsPanel}{resourcePanel}
      </aside>
    </div>
    <details className="learner-account-details"><summary>Account and achievements</summary><div className="dashboard-panels">{certificatesPanel}{paymentsPanel}{supportPanel}</div></details>
  </div>;
}
