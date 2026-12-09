import { requireIdentity } from "@/features/auth/identity";
import { DataTable, EmptyState, PageTitle, Panel, SectionTitle, Status } from "./ui";

export async function MemberInstructor() {
  const user = await requireIdentity("instructor");
  const { data: assignments, error } = await user.client.from("cohort_instructors").select("cohort_id").eq("instructor_id", user.id);
  if (error) throw new Error("Cohort assignments unavailable");
  const ids = (assignments ?? []).map((assignment) => assignment.cohort_id);
  if (!ids.length) return <><PageTitle title="Instructor workspace" /><Panel><EmptyState title="No assigned cohorts" /></Panel></>;
  const [cohorts, sessions, enrolments] = await Promise.all([
    user.client.from("cohorts").select("id,name,status").in("id", ids).order("starts_at"),
    user.client.from("cohort_schedule_items").select("id,title,cohort_id,starts_at").in("cohort_id", ids).order("starts_at").limit(100),
    user.client.from("enrolments").select("id,cohort_id,student_id,status").in("cohort_id", ids).limit(100),
  ]);
  if (cohorts.error || sessions.error || enrolments.error) throw new Error("Instructor records unavailable");
  const name = (id: string | null) => cohorts.data?.find((cohort) => cohort.id === id)?.name ?? "Cohort";
  const learnerIds = [...new Set((enrolments.data ?? []).map((enrolment) => enrolment.student_id))];
  const { data: learners } = learnerIds.length ? await user.client.from("profiles").select("id,display_name").in("id", learnerIds) : { data: [] };
  return <><PageTitle eyebrow="Staff workspace" title="Instructor workspace" description="Review the cohorts assigned to your account." /><div className="content-flow">
    <Panel className="content-panel"><SectionTitle title="Assigned cohorts" />
      <DataTable caption="Assigned cohorts" columns={["Cohort", "Status"]} rows={(cohorts.data ?? []).map((cohort) => ({
        key: cohort.id, cells: [cohort.name, <Status key="status">{cohort.status}</Status>],
      }))} />
    </Panel>
    <Panel className="content-panel"><SectionTitle title="Cohort schedule" />
      <DataTable caption="Assigned cohort schedule" columns={["Session", "Cohort", "Starts (UTC)"]} rows={(sessions.data ?? []).map((session) => ({
        key: session.id, cells: [session.title, name(session.cohort_id),
          new Intl.DateTimeFormat("en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" }).format(new Date(session.starts_at))],
      }))} />
    </Panel>
    <Panel className="content-panel"><SectionTitle title="Learners" />
      <DataTable caption="Learners in assigned cohorts" columns={["Learner", "Cohort", "Enrolment"]} rows={(enrolments.data ?? []).map((row) => ({
        key: row.id, cells: [learners?.find((learner) => learner.id === row.student_id)?.display_name || row.student_id, name(row.cohort_id), row.status],
      }))} />
    </Panel>
  </div></>;
}
