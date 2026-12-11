import { BookOpen, CheckCircle2, LockKeyhole, FileText, ArrowRight, Video } from "lucide-react";
import { AcademicPlanner, type PlannerEvent } from "./academic-planner";
import { joinWindow } from "@/features/zoom/policy";
import { categories } from "@/features/curriculum/resource-categories";
import { timeFormatter } from "@/features/dashboard/format";
import { validUuid } from "@/features/auth/policy";
import { CourseArtwork } from "./course-artwork";
import Link from "next/link";
import { requireIdentity } from "@/features/auth/identity";
import { ButtonLink, DataTable, EmptyState, PageTitle, Panel, Progress, SectionTitle, Status } from "./ui";

export async function MemberLearning({ view, selected, search = "", category = "", programmeFilter = "", fileType = "", page = 1 }: { view: "overview" | "courses" | "calendar" | "live" | "resources"; selected?: string; search?: string; category?: string; programmeFilter?: string; fileType?: string; page?: number }) {
  const user = await requireIdentity("student");
  if (view === "calendar" || view === "live") {
    const [events, announcements, recordings] = await Promise.all([
      user.client.from("cohort_schedule_items").select("id,cohort_id,title,description,kind,starts_at,ends_at,join_enabled,has_attendee_link,cancelled_at,cohorts(name)").eq("status", "published").order("starts_at",{ascending:false}).limit(100),
      user.client.from("announcements").select("id,title,body,publishes_at").eq("status", "published")
        .lte("publishes_at", new Date().toISOString()).order("publishes_at", { ascending: false }).limit(30),
      user.client.from("zoom_recordings").select("id,title,released_at").eq("status","ready").not("released_at","is",null)
        .order("released_at",{ascending:false}).limit(50),
    ]);
    if (events.error || announcements.error || recordings.error) throw new Error("Schedule unavailable");
    const { data: profile } = await user.client.from("profiles").select("time_zone").eq("id", user.id).maybeSingle();
    const format = timeFormatter(profile?.time_zone);
    const groups=[...new Set((events.data ?? []).map(event=>event.cohort_id))];
    const teachers=await Promise.all(groups.map(target=>user.client.rpc("lms_schedule_instructors",{target})));
    const now=new Date().getTime();
    const sessions=(events.data ?? []).filter(event=>["session","workshop"].includes(event.kind));
    const schedule = sessions.map((event) => ({
      key:event.id,
      cells:[<div key="class"><strong>{event.title}</strong>{event.cohorts?.name && <small className="session-cohort">{event.cohorts.name}</small>}{event.description && <p>{event.description}</p>}</div>,
        format.format(new Date(event.starts_at)),event.ends_at ? format.format(new Date(event.ends_at)) : "—",
        teachers.flatMap(group=>group.data ?? []).filter(item=>item.schedule_id===event.id).map(item=>item.instructor).join(", ") || "—",
        event.cancelled_at ? <Status>Cancelled</Status> : joinWindow(event.starts_at,event.ends_at,now) ?
          <div className="session-status"><Status tone="plum">{Date.parse(event.starts_at)>now?"Starting soon":"Live now"}</Status>{event.join_enabled && event.has_attendee_link && <a className="button button--primary" key={event.id} href={`/api/zoom/join/${event.id}`}>Join live class</a>}</div> :
          Date.parse(event.ends_at ?? event.starts_at)>now ? <div className="session-status"><Status>Scheduled</Status><small>Join opens 20 minutes before class</small></div> : <Status>Completed</Status>],
    }));
    const upcoming = schedule.filter((_,index)=>{
      const event=sessions[index];
      return !event.cancelled_at && (event.ends_at ? Date.parse(event.ends_at) : Date.parse(event.starts_at)+7200000)>=now;
    }).reverse();
    const zone=format.resolvedOptions().timeZone;
    const localDate=(value:string)=>new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(value));
    const planner: PlannerEvent[]=sessions.filter(event=>!event.cancelled_at).map(event=>({id:event.id,title:event.title,date:localDate(event.starts_at),detail:format.format(new Date(event.starts_at)),kind:"class"}));
    if(view==="calendar"){
      const {data:enrolments,error}=await user.client.from("enrolments").select("id,cohort_id").eq("student_id",user.id).eq("status","approved");
      if(error) throw new Error("Learning calendar unavailable");
      for(const membership of enrolments ?? []){
        const path=await user.client.rpc("lms_learning_path",{current_enrolment:membership.id});
        if(path.error) throw new Error("Learning calendar unavailable");
        const ids=(path.data ?? []).filter(item=>item.available).map(item=>item.lesson_id);
        if(!ids.length)continue;
        const [tasks,quizzes,overrides]=await Promise.all([
          user.client.from("assignments").select("id,title,lesson_id,due_at").in("lesson_id",ids).eq("status","published"),
          user.client.from("assessments").select("id,title,lesson_id,due_at").in("lesson_id",ids).eq("status","published"),
          membership.cohort_id?user.client.from("cohort_assignment_deadlines").select("assignment_id,due_at").eq("cohort_id",membership.cohort_id):{data:[],error:null}
        ]);
        if(tasks.error || quizzes.error || overrides.error)throw new Error("Learning deadlines unavailable");
        for(const task of [...(tasks.data ?? []).map(item=>({...item,kind:"assignment" as const,due_at:overrides.data?.find(row=>row.assignment_id===item.id)?.due_at ?? item.due_at})),...(quizzes.data ?? []).map(item=>({...item,kind:"assessment" as const}))]) if(task.due_at) planner.push({id:membership.id+task.id,title:task.title,date:localDate(task.due_at),detail:format.format(new Date(task.due_at)),kind:task.kind,href:`/learn/${task.lesson_id}?enrolment=${membership.id}`});
      }
      return <><PageTitle title="Calendar" description={`Your classes and learning deadlines · ${zone}`} /><AcademicPlanner events={planner} today={localDate(new Date().toISOString())}/></>;
    }
    return <><PageTitle title="Live classes" description={`Your cohort sessions and recordings · ${zone}`} />
      <div className="content-flow">
        <section className="content-flow"><SectionTitle title="Upcoming classes"/>{upcoming.length ? upcoming.map(item=><article className="live-session-row panel" key={item.key}><span className="tile-icon"><Video size={22}/></span><div>{item.cells[0]}<p className="muted">{item.cells[1]}{item.cells[2]!=="—" && <> – {item.cells[2]}</>}</p><small>{item.cells[3]}</small></div><div className="session-action">{item.cells[4]}</div></article>) : <Panel><EmptyState title="No upcoming classes"/></Panel>}</section>
        <Panel><DataTable caption="Past and cancelled classes" columns={["Session","Starts","Ends","Instructor","Access"]}
          rows={schedule.filter(entry=>!upcoming.includes(entry))} /></Panel>
        <Panel className="content-panel"><SectionTitle title="Previous session recordings" />
          {recordings.data?.length ? <ul>{recordings.data.map(recording=><li className="recording-row" key={recording.id}>
            <Video size={18} aria-hidden="true"/><div><Link href={`/student/recordings/${recording.id}`} className="text-link">{recording.title}</Link>{recording.released_at && <small>Available · {format.format(new Date(recording.released_at))}</small>}</div>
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
    const owned = await user.client.from("enrolments").select("course_id").eq("student_id",user.id);
    const courseIds=[...new Set((owned.data ?? []).map(item=>item.course_id))];
    const programmes=courseIds.length?await user.client.from("programme_courses").select("programmes(id,title)").in("course_id",courseIds):{data:[],error:null};
    if(owned.error || programmes.error)throw new Error("Resource filters unavailable");
    const choices=[...new Map((programmes.data ?? []).flatMap(item=>item.programmes?[[item.programmes.id,item.programmes.title] as const]:[]))];
    const selectedProgramme=validUuid(programmeFilter)&&choices.some(item=>item[0]===programmeFilter)?programmeFilter:"";
    const types=["pdf","docx","xlsx","csv","sql","pbix","png","jpg","zip"];
    const extension=types.includes(fileType)?fileType:"";
    const request = user.client.from("learning_resources").select("id,title,description,category,scope,updated_at,object_key", { count: "exact" })
      .eq("status", "published").order("title").order("id").range((page-1)*24, page*24-1);
    if (term) request.ilike("title", `%${term.replace(/[\\%_]/g, "\\$&")}%`);
    if (filter) request.eq("category", filter);
    if(selectedProgramme)request.eq("programme_id",selectedProgramme);
    if(extension)request.ilike("object_key",`%.${extension}`);
    const { data, error, count } = await request;
    if (error) throw new Error("Resources unavailable");
    const pageLink = (next: number) => `/student/resources?${new URLSearchParams({ q: term, category: filter ?? "", programme:selectedProgramme, type:extension, page: String(next) })}`;
    return <>
      <PageTitle eyebrow="Student workspace" title="Resource library" description="Find templates, guides and practical materials available to your enrolments." />
      <Panel className="content-panel"><form method="get" className="library-toolbar">
        <label className="field"><span>Search resource titles</span><input type="search" name="q" maxLength={100} defaultValue={term} /></label>
        <label className="field"><span>Category</span><select name="category" defaultValue={filter ?? ""}>
          <option value="">All categories</option>{categories.map((name) => <option key={name}>{name}</option>)}
        </select></label>
        {choices.length>0 && <label className="field"><span>Programme-specific resources</span><select name="programme" defaultValue={selectedProgramme}><option value="">All programmes</option>{choices.map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></label>}
        <label className="field"><span>File type</span><select name="type" defaultValue={extension}><option value="">All types</option>{types.map(type=><option key={type} value={type}>{type.toUpperCase()}</option>)}</select></label>
        <button className="button button--primary" type="submit">Search library</button>
      </form></Panel>
      <div className="content-flow">
        {data.length ? <Panel className="content-panel"><div className="resource-list">
          {data.map((resource) => <article className="resource-row" key={resource.id}>
            <span className="tile-icon resource-type"><FileText size={21}/></span><div><small>{resource.object_key.match(/\.([a-z0-9]{1,6})$/i)?.[1]?.toUpperCase() ?? "File"} · {resource.category} · {resource.scope === "global" ? "Academy" : resource.scope} · Updated {new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(resource.updated_at))}</small>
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
    user.client.from("enrolments").select("id,course_id,cohort_id,mode,status,cohorts(name,starts_at)").eq("student_id", user.id).order("created_at", { ascending: false }),
    user.client.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
  ]);
  if (enrolmentError) throw new Error("Enrolments unavailable");
  const ids = [...new Set((enrolments ?? []).map((enrolment) => enrolment.course_id))];
  const [courses, groupings, enrolmentPaths] = await Promise.all([
    ids.length ? user.client.from("courses").select("id,title,summary").in("id", ids) : { data: [], error: null },
    ids.length ? user.client.from("programme_courses").select("course_id,programmes(id,title,summary,cover_key,status)").in("course_id", ids) : { data: [], error: null },
    Promise.all((enrolments ?? []).map(async (enrolment) => ({
      id: enrolment.id, path: await user.client.rpc("lms_learning_path", { current_enrolment: enrolment.id }),
    }))),
  ]);
  if (courses.error || groupings.error || enrolmentPaths.some((entry) => entry.path.error)) throw new Error("Learning paths unavailable");
  const selectedMembership=enrolments?.find(item=>item.id===selected);
  return <>
    {selectedMembership && <Link href="/student/courses" className="back-link">All programmes</Link>}
    <PageTitle eyebrow="Student workspace" title={selectedMembership ? "Programme overview" : view === "courses" ? "My learning" : `Welcome${profile?.display_name ? `, ${profile.display_name}` : ""}`}
      description="Resume where you left off or explore the lessons released for your enrolment." />
    <div className="content-flow wide-content">
      {enrolments?.length ? (selectedMembership ? [selectedMembership] : enrolments).map((enrolment) => {
        const course = courses.data?.find((item) => item.id === enrolment.course_id);
        const programme = groupings.data?.find((item) => item.course_id === enrolment.course_id && item.programmes?.status === "published")?.programmes;
        const path = enrolmentPaths.find((entry) => entry.id === enrolment.id)?.path.data ?? [];
        const open = path.filter((lesson) => lesson.available);
        const resume = open.filter((lesson) => !lesson.completed && lesson.last_opened)
          .sort((a,b) => Date.parse(b.last_opened)-Date.parse(a.last_opened))[0]
          ?? open.find((lesson) => !lesson.completed) ?? open[0];
        const completed = path.filter((lesson) => lesson.completed).length;
        const groups: { title: string; lessons: typeof path }[]=[];
        for(const item of path){if(groups.at(-1)?.title!==item.module_title)groups.push({title:item.module_title,lessons:[]});groups.at(-1)!.lessons.push(item);}
        const duration=path.reduce((sum,item)=>sum+(item.duration_minutes ?? 0),0);
        const cover=programme?.cover_key ? `/api/curriculum-assets/cover/${programme.id}` : undefined;
        return <article className={`programme-card panel ${selectedMembership?"programme-card--detail":""}`} key={enrolment.id}>
          <CourseArtwork title={course?.title ?? programme?.title ?? "Course"} cover={cover}/>
          <div className="programme-copy">
            <div className="lesson-meta"><Status tone="plum">{enrolment.mode==="self_paced"?"Self-paced":"Instructor-led"}</Status><Status>{enrolment.status[0].toUpperCase()+enrolment.status.slice(1)}</Status></div>
            <h2>{course?.title ?? "Course enrolment"}</h2>{programme && <p className="muted">{programme.title}</p>}
            {enrolment.cohorts && <p className="muted">{enrolment.cohorts.name} · <Link className="text-link" href="/student/live">Class schedule</Link></p>}
            {course?.summary && <p>{course.summary}</p>}{selectedMembership && programme?.summary && programme.summary!==course?.summary && <p>{programme.summary}</p>}
            {!!path.length && <div className="programme-progress"><span>{groups.length} {groups.length===1?"module":"modules"} · {path.length} {path.length===1?"lesson":"lessons"}{duration>0 && ` · ${duration} min`}</span><Progress label={`Progress in ${course?.title ?? "course"}`} value={Math.round(completed*100/path.length)}/><small>{completed} of {path.length} lessons completed</small></div>}
            <div className="editor-row">{resume && <ButtonLink href={`/learn/${resume.lesson_id}?enrolment=${enrolment.id}`}>Resume learning <ArrowRight size={16}/></ButtonLink>}
            {!selectedMembership && <ButtonLink tone="secondary" href={`/student/courses?enrolment=${enrolment.id}`}>View programme</ButtonLink>}</div>
            {!resume && <p>No lessons available yet. Contact the Academy if you need help with access.</p>}
          </div>
          {!!selectedMembership && <section className="programme-curriculum"><SectionTitle title="Curriculum"/>{groups.map((group,index)=><details className="module-group" key={index} open={index===0}><summary>{group.title}<small>{group.lessons.filter(item=>item.completed).length}/{group.lessons.length}</small></summary>
            {group.lessons.map(item=>{const Icon=item.completed?CheckCircle2:item.available?BookOpen:LockKeyhole;const row=<><Icon size={18}/><span>{item.lesson_title}<small>{item.duration_minutes ? `${item.duration_minutes} min · `:""}{item.completed?"Completed":item.available?item.kind:"Locked · pending release or prerequisite"}</small></span></>;return item.available ? <Link key={item.lesson_id} className="lesson-row" href={`/learn/${item.lesson_id}?enrolment=${enrolment.id}`}>{row}</Link>:<div className="lesson-row lesson-row--locked" key={item.lesson_id}>{row}</div>})}
          </details>)}</section>}
        </article>;
      }) : <Panel><EmptyState title="No enrolments yet"><p>Contact the Academy to enrol in a programme.</p></EmptyState></Panel>}
    </div>
  </>;
}
