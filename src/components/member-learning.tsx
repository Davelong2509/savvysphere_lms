import { joinWindow } from "@/features/zoom/policy";
import { categories } from "@/features/curriculum/resource-categories";
import Image from "next/image";
import Link from "next/link";
import { requireIdentity } from "@/features/auth/identity";
import { ButtonLink, DataTable, EmptyState, PageTitle, Panel, Progress, SectionTitle, Status } from "./ui";

export async function MemberLearning({ view, selected, search = "", category = "", page = 1 }: { view: "overview" | "courses" | "calendar" | "resources"; selected?: string; search?: string; category?: string; page?: number }) {
  const user = await requireIdentity("student");
  if (view === "calendar") {
    const [events, announcements, recordings] = await Promise.all([
      user.client.from("cohort_schedule_items").select("id,cohort_id,title,description,starts_at,ends_at,join_enabled,has_attendee_link,cancelled_at").eq("status", "published").order("starts_at",{ascending:false}).limit(100),
      user.client.from("announcements").select("id,title,body,publishes_at").eq("status", "published")
        .lte("publishes_at", new Date().toISOString()).order("publishes_at", { ascending: false }).limit(30),
      user.client.from("zoom_recordings").select("id,title,released_at").eq("status","ready").not("released_at","is",null)
        .order("released_at",{ascending:false}).limit(50),
    ]);
    if (events.error || announcements.error || recordings.error) throw new Error("Schedule unavailable");
    const { data: profile } = await user.client.from("profiles").select("time_zone").eq("id", user.id).maybeSingle();
    const format = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: profile?.time_zone ?? "UTC" });
    const groups=[...new Set((events.data ?? []).map(event=>event.cohort_id))];
    const teachers=await Promise.all(groups.map(target=>user.client.rpc("lms_schedule_instructors",{target})));
    const now=new Date().getTime();
    const schedule = (events.data ?? []).map((event) => ({
      key:event.id,
      cells:[<div key="class"><strong>{event.title}</strong>{event.description && <p>{event.description}</p>}</div>,
        format.format(new Date(event.starts_at)),event.ends_at ? format.format(new Date(event.ends_at)) : "—",
        teachers.flatMap(group=>group.data ?? []).filter(item=>item.schedule_id===event.id).map(item=>item.instructor).join(", ") || "—",
        event.cancelled_at ? "Cancelled" : event.join_enabled && event.has_attendee_link && joinWindow(event.starts_at,event.ends_at,now) ?
          <a className="text-link" key={event.id} href={`/api/zoom/join/${event.id}`}>Join live class</a> :
          Date.parse(event.ends_at ?? event.starts_at)>now ? "Join opens 20 minutes before class" : "Completed"],
    }));
    const upcoming = schedule.filter((_,index)=>{
      const event=events.data[index];
      return !event.cancelled_at && (event.ends_at ? Date.parse(event.ends_at) : Date.parse(event.starts_at)+7200000)>=now;
    }).reverse();
    return <><PageTitle title="Schedule" description={`Times shown in ${profile?.time_zone ?? "UTC"}.`} />
      <div className="content-flow">
        <Panel><DataTable caption="Upcoming classes" columns={["Session","Starts","Ends","Instructor","Access"]} rows={upcoming} /></Panel>
        <Panel><DataTable caption="Past and cancelled classes" columns={["Session","Starts","Ends","Instructor","Access"]}
          rows={schedule.filter(entry=>!upcoming.includes(entry))} /></Panel>
        <Panel className="content-panel"><SectionTitle title="Previous session recordings" />
          {recordings.data?.length ? <ul>{recordings.data.map(recording=><li key={recording.id}>
            <Link href={`/student/recordings/${recording.id}`} className="text-link">{recording.title}</Link>
          </li>)}</ul> : <p>No recordings have been published for your cohorts.</p>}
        </Panel>
        {!!announcements.data?.length && <Panel className="content-panel"><SectionTitle title="Announcements" />
          {announcements.data.map((item) => <article key={item.id}><h3><strong>{item.title}</strong></h3><p className="curriculum-reading">{item.body}</p></article>)}
        </Panel>}
      </div>
    </>;
  }
  if (view === "resources") {
    const term = search.trim().slice(0, 100);
    const filter = categories.find((name) => name === category);
    const request = user.client.from("learning_resources").select("id,title,description,category,scope", { count: "exact" })
      .eq("status", "published").order("title").order("id").range((page-1)*24, page*24-1);
    if (term) request.ilike("title", `%${term.replace(/[\\%_]/g, "\\$&")}%`);
    if (filter) request.eq("category", filter);
    const { data, error, count } = await request;
    if (error) throw new Error("Resources unavailable");
    const pageLink = (next: number) => `/student/resources?${new URLSearchParams({ q: term, category: filter ?? "", page: String(next) })}`;
    return <>
      <PageTitle eyebrow="Student workspace" title="Resource library" description="Find templates, guides and practical materials available to your enrolments." />
      <Panel className="content-panel"><form method="get" className="settings-form">
        <label className="field"><span>Search resource titles</span><input type="search" name="q" maxLength={100} defaultValue={term} /></label>
        <label className="field"><span>Category</span><select name="category" defaultValue={filter ?? ""}>
          <option value="">All categories</option>{categories.map((name) => <option key={name}>{name}</option>)}
        </select></label>
        <button className="button" type="submit">Search library</button>
      </form></Panel>
      <div className="content-flow">
        {data.length ? <Panel className="content-panel"><div className="resource-list">
          {data.map((resource) => <article className="resource-row" key={resource.id}>
            <div><small>{resource.category} · {resource.scope === "global" ? "Academy" : resource.scope}</small>
              <h3>{resource.title}</h3>{resource.description && <p>{resource.description}</p>}</div>
            <a className="button button--secondary" href={`/api/resources/${resource.id}`}>Download<span className="sr-only"> {resource.title}</span></a>
          </article>)}
        </div></Panel> : <Panel><EmptyState title="No matching resources"><p>Try another search or category.</p></EmptyState></Panel>}
        <nav aria-label="Resource pages" className="toolbar">
          {page > 1 && <Link className="text-link" href={pageLink(page-1)}>Previous</Link>}
          <span>Page {page}</span>
          {page * 24 < (count ?? 0) && <Link className="text-link" href={pageLink(page+1)}>Next</Link>}
        </nav>
      </div>
    </>;

  }
  const [
    { data: enrolments, error: enrolmentError }, { data: profile },
  ] = await Promise.all([
    user.client.from("enrolments").select("id,course_id,cohort_id,mode,status").eq("student_id", user.id).order("created_at", { ascending: false }),
    user.client.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
  ]);
  if (enrolmentError) throw new Error("Enrolments unavailable");
  const ids = [...new Set((enrolments ?? []).map((enrolment) => enrolment.course_id))];
  const [courses, groupings, enrolmentPaths] = await Promise.all([
    ids.length ? user.client.from("courses").select("id,title,summary").in("id", ids) : { data: [], error: null },
    ids.length ? user.client.from("programme_courses").select("course_id,programmes(id,title,cover_key,status)").in("course_id", ids) : { data: [], error: null },
    Promise.all((enrolments ?? []).map(async (enrolment) => ({
      id: enrolment.id, path: await user.client.rpc("lms_learning_path", { current_enrolment: enrolment.id }),
    }))),
  ]);
  if (courses.error || groupings.error || enrolmentPaths.some((entry) => entry.path.error)) throw new Error("Learning paths unavailable");
  return <>
    <PageTitle eyebrow="Student workspace" title={view === "courses" ? "My learning" : `Welcome${profile?.display_name ? `, ${profile.display_name}` : ""}`}
      description="Resume where you left off or explore the lessons released for your enrolment." />
    <div className="content-flow wide-content">
      {enrolments?.length ? enrolments.map((enrolment) => {
        const course = courses.data?.find((item) => item.id === enrolment.course_id);
        const programme = groupings.data?.find((item) => item.course_id === enrolment.course_id && item.programmes?.status === "published")?.programmes;
        const path = enrolmentPaths.find((entry) => entry.id === enrolment.id)?.path.data ?? [];
        const open = path.filter((lesson) => lesson.available);
        const resume = open.filter((lesson) => !lesson.completed && lesson.last_opened)
          .sort((a,b) => Date.parse(b.last_opened)-Date.parse(a.last_opened))[0]
          ?? open.find((lesson) => !lesson.completed) ?? open[0];
        const completed = path.filter((lesson) => lesson.completed).length;
        return <Panel className="content-panel" key={enrolment.id}>
          <SectionTitle title={course?.title ?? "Course enrolment"}><Status tone={selected === enrolment.id ? "plum" : "neutral"}>{enrolment.status}</Status></SectionTitle>
          {programme && <p>{programme.title}</p>}
          {programme?.cover_key && <Image className="course-cover" src={`/api/curriculum-assets/cover/${programme.id}`} alt="" width={260} height={140} unoptimized />}
          <p>{enrolment.mode === "self_paced" ? "Self-paced" : "Instructor-led"}</p>
          {!!course?.summary && <p>{course.summary}</p>}
          {!!path.length && <><Progress label={`Progress in ${course?.title ?? "course"}`} value={Math.round(completed * 100 / path.length)} />
            <p>{completed} of {path.length} lessons completed</p></>}
          {resume ? <ButtonLink href={`/learn/${resume.lesson_id}?enrolment=${enrolment.id}`}>Resume learning</ButtonLink>
            : <p>No lessons are available yet. Check approval, access dates or prerequisites with the Academy.</p>}
          {view === "courses" && open.length > 0 && <ul className="content-flow">
            {open.map((lesson) => <li key={lesson.lesson_id}><Link className="text-link" href={`/learn/${lesson.lesson_id}?enrolment=${enrolment.id}`}>{lesson.lesson_title}</Link></li>)}
          </ul>}
        </Panel>;
      }) : <Panel><EmptyState title="No enrolments yet"><p>Contact the Academy to enrol in a programme.</p></EmptyState></Panel>}
    </div>
  </>;
}
