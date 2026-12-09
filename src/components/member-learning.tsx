import Link from "next/link";
import { requireIdentity } from "@/features/auth/identity";
import { DataTable, EmptyState, PageTitle, Panel, SectionTitle, Status } from "./ui";

export async function MemberLearning({ view, selected }: { view: "overview" | "courses" | "calendar" | "resources"; selected?: string }) {
  const user = await requireIdentity("student");
  if (view === "calendar") {
    const { data: events, error } = await user.client.from("cohort_schedule_items")
      .select("id,title,starts_at,ends_at").eq("status", "published").order("starts_at").limit(100);
    if (error) throw new Error("Schedule unavailable");
    const { data: profile } = await user.client.from("profiles").select("time_zone").eq("id", user.id).maybeSingle();
    const format = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: profile?.time_zone ?? "UTC" });
    return <><PageTitle title="Schedule" description={`Times shown in ${profile?.time_zone ?? "UTC"}.`} /><Panel>
      <DataTable caption="Cohort schedule" columns={["Session", "Starts", "Ends"]} rows={(events ?? []).map((event) => ({
        key: event.id, cells: [event.title, format.format(new Date(event.starts_at)), event.ends_at ? format.format(new Date(event.ends_at)) : "—"],
      }))} />
    </Panel></>;
  }
  if (view === "resources") {
    const { data, error } = await user.client.from("learning_resources").select("id,title").order("title");
    if (error) throw new Error("Resources unavailable");
    return <><PageTitle title="Resources" description="Download materials available to your enrolments." /><Panel>
      <DataTable caption="Learning resources" columns={["Resource", "Download"]} rows={(data ?? []).map((resource) => ({
        key: resource.id, cells: [resource.title, <a className="text-link" key={resource.id} href={`/api/resources/${resource.id}`}>Download {resource.title}</a>],
      }))} />
    </Panel></>;
  }
  const [
    { data: enrolments, error: enrolmentError }, { data: profile },
  ] = await Promise.all([
    user.client.from("enrolments").select("id,course_id,cohort_id,mode,status").eq("student_id", user.id).order("created_at", { ascending: false }),
    user.client.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
  ]);
  if (enrolmentError) throw new Error("Enrolments unavailable");
  const ids = [...new Set((enrolments ?? []).map((enrolment) => enrolment.course_id))];
  const [courses, lessons] = ids.length ? await Promise.all([
    user.client.from("courses").select("id,title").in("id", ids),
    user.client.from("lessons").select("id,title,course_id").in("course_id", ids).order("position"),
  ]) : [{ data: [] }, { data: [] }];
  return <>
    <PageTitle eyebrow="Student workspace" title={view === "courses" ? "My learning" : `Welcome${profile?.display_name ? `, ${profile.display_name}` : ""}`}
      description="Your approved and released lessons appear with the programme they belong to." />
    <div className="content-flow wide-content">
      {enrolments?.length ? enrolments.map((enrolment) => {
        const title = courses.data?.find((course) => course.id === enrolment.course_id)?.title ?? "Programme enrolment";
        const visible = enrolment.status === "approved" ? lessons.data?.filter((lesson) => lesson.course_id === enrolment.course_id) ?? [] : [];
        return <Panel className="content-panel" key={enrolment.id}>
          <SectionTitle title={title}><Status tone={selected === enrolment.id ? "plum" : "neutral"}>{enrolment.status}</Status></SectionTitle>
          <p>{enrolment.mode === "self_paced" ? "Self-paced" : "Instructor-led"}</p>
          {visible.length ? <ul className="content-flow">{visible.map((lesson) => <li key={lesson.id}><Link href={`/learn/${lesson.id}`} className="text-link">{lesson.title}</Link></li>)}</ul>
            : <p>No lessons are available for this enrolment yet.</p>}
        </Panel>;
      }) : <Panel><EmptyState title="No enrolments yet"><p>Contact the Academy to enrol in a programme.</p></EmptyState></Panel>}
    </div>
  </>;
}
