import { ZoomClassroomEditor } from "./zoom-classroom-editor";
import { approveOrResend, inviteOrAssign } from "@/features/auth/admin";
import type { Tables } from "@/lib/database.types";
import { ActionForm, EmailField } from "./auth-forms";
import { EditForm, EditorDetails, EditorInput, EditorSelect, EditorText, Publication, type Option } from "./curriculum-form";
import { DataTable, Panel, SectionTitle } from "./ui";
import type { EditorClient } from "./curriculum-course";

export function CohortFields({ cohort }: { cohort?: Tables<"cohorts"> }) {
  return <>
    <EditorInput name="title" label="Cohort name" value={cohort?.name} required />
    <EditorInput name="starts_at" label="Start (UTC)" type="datetime-local" value={cohort?.starts_at} required />
    <EditorInput name="ends_at" label="End (UTC)" type="datetime-local" value={cohort?.ends_at} />
    <EditorInput name="time_zone" label="Cohort time zone (IANA)" value={cohort?.time_zone ?? "Europe/London"} required /><Publication value={cohort?.status} />
  </>;
}

export async function CurriculumCohort({ client, cohort, manager, lessons, instructors }: {
  client: EditorClient; cohort: Tables<"cohorts">; manager: boolean; lessons: Tables<"lessons">[]; instructors: Option[];
}) {
  const [schedule, releases, announcements, assignments, deadlines, staff, learners] = await Promise.all([
    client.from("cohort_schedule_items").select("id,title,kind,lesson_id,starts_at,ends_at,status,description,instructor_id,join_enabled,cancelled_at").eq("cohort_id", cohort.id).order("starts_at"),
    client.from("cohort_lesson_releases").select("*").eq("cohort_id", cohort.id),
    client.from("announcements").select("*").eq("cohort_id", cohort.id).order("publishes_at", { ascending: false }),
    client.from("assignments").select("id,title").eq("course_id", cohort.course_id),
    client.from("cohort_assignment_deadlines").select("*").eq("cohort_id", cohort.id),
    client.from("cohort_instructors").select("instructor_id").eq("cohort_id", cohort.id),
    client.from("enrolments").select("id,status,student_id").eq("cohort_id", cohort.id).order("created_at"),
  ]);
  if ([schedule,releases,announcements,assignments,deadlines,staff,learners].some((item) => item.error)) throw new Error("Cohort editor unavailable");
  const lessonOptions: Option[] = lessons.map((lesson) => [lesson.id, lesson.title]);
  const liveOptions: Option[] = lessons.filter((lesson) => lesson.kind === "live").map((lesson) => [lesson.id,lesson.title]);
  const assignmentOptions: Option[] = (assignments.data ?? []).map((assignment) => [assignment.id,assignment.title]);
  const teacherOptions = (staff.data ?? []).map(({ instructor_id }): Option =>
    instructors.find(([id])=>id===instructor_id) ?? [instructor_id,"Assigned instructor"]);
  const recordingOptions: Option[] = lessons.filter(lesson=>lesson.kind==="live"||lesson.kind==="recording").map(lesson=>[lesson.id,lesson.title]);
  const ids = (learners.data ?? []).map((row) => row.student_id);
  const { data: profiles } = ids.length ? await client.from("profiles").select("id,display_name").in("id", ids) : { data: [] };

  const now=new Date().getTime();
  return <div className="content-flow">
    <Panel className="content-panel"><SectionTitle title={cohort.name} />
      <EditForm operation="cohort" id={cohort.id}><CohortFields cohort={cohort} /></EditForm>
    </Panel>
    {manager && <EditorDetails title="Instructors and student allocation">
      {instructors.length > 0 && <EditForm operation="cohort_instructor" parent={cohort.id} label="Assign cohort instructor">
        <EditorSelect name="related" label="Instructor" choices={instructors} placeholder="Choose an instructor" required />
      </EditForm>}
      {staff.data?.map(({ instructor_id }) => <EditForm operation="cohort_instructor" key={instructor_id} parent={cohort.id}
        related={instructor_id} options={{ remove:"true" }} label={`Remove instructor: ${instructors.find(([id]) => id === instructor_id)?.[1] ?? instructor_id}`} />)}
      <ActionForm action={inviteOrAssign} label="Allocate and invite learner">
        <EmailField id="cohort-learner-email" />
        <input type="hidden" name="offering" value={cohort.offering_id} />
        <input type="hidden" name="cohort" value={cohort.id} />
        <input type="hidden" name="intent" value="invite" />
        <p>Use this to add a sponsored learner. Approve order-linked learners from the roster after payment is verified.</p>
      </ActionForm>
    </EditorDetails>}
    <EditorDetails title="Cohort roster">
      <DataTable caption="Cohort learners" columns={manager ? ["Student", "Access", "Action"] : ["Student", "Access"]}
        rows={(learners.data ?? []).map((row) => ({
          key: row.id, cells: [
            profiles?.find((profile) => profile.id === row.student_id)?.display_name || row.student_id,
            row.status,
            ...(manager ? [row.status === "pending" || row.status === "approved" ?
              <ActionForm key={row.id} action={approveOrResend} label={row.status === "pending" ? "Approve and invite" : "Resend invitation"}>
                <input type="hidden" name="enrolment" value={row.id} /><input type="hidden" name="intent" value={row.status === "pending" ? "approve" : "resend"} />
              </ActionForm> : "—"] : []),
          ],
        }))} />
    </EditorDetails>
    <EditorDetails title="Class schedule">
      <EditForm operation="schedule" parent={cohort.id} label="Add session"><ScheduleFields choices={liveOptions} /></EditForm>
      {schedule.data?.map(async (item) => {
        const url=item.kind==="milestone" ? null : (await client.rpc("lms_zoom_join",{target:item.id,staff_view:true})).data;
        return <EditorDetails key={item.id} title={`${item.title}${item.cancelled_at ? " · Cancelled" : Date.parse(item.ends_at ?? item.starts_at)<now ? " · Past" : ""}`}>
          {!item.cancelled_at && <EditForm operation="schedule" id={item.id}><ScheduleFields choices={liveOptions} item={item} attendee={url} /></EditForm>}
          {item.kind!=="milestone" && <ZoomClassroomEditor client={client} session={item} teachers={teacherOptions} lessons={recordingOptions} manager={manager} />}
        </EditorDetails>;
      })}
    </EditorDetails>
    <EditorDetails title="Scheduled and manual lesson release">
      {lessonOptions.length ? <EditForm operation="release" parent={cohort.id} label="Save release rule">
        <EditorSelect name="related" label="Lesson" choices={lessonOptions} placeholder="Choose a lesson" required />
        <ReleaseFields />
      </EditForm> : <p>Create a lesson in this course first.</p>}
      {releases.data?.map((row) => <EditorDetails key={row.lesson_id} title={`${lessonOptions.find(([id]) => id === row.lesson_id)?.[1] ?? "Lesson"} · ${row.rule}${row.unlocked_at ? " · unlocked" : ""}`}>
        <EditForm operation="release" parent={cohort.id} related={row.lesson_id}><ReleaseFields row={row} /></EditForm>
        <EditForm operation="unlock" parent={cohort.id} related={row.lesson_id}
          options={{ remove: String(!!row.unlocked_at) }} label={row.unlocked_at ? "Remove manual unlock" : "Unlock for this cohort"} />
      </EditorDetails>)}
    </EditorDetails>
    <EditorDetails title="Assignment deadlines">
      {assignmentOptions.length ? <EditForm operation="deadline" parent={cohort.id} label="Set deadline">
        <EditorSelect name="related" label="Assignment" choices={assignmentOptions} placeholder="Choose an assignment" required />
        <EditorInput name="starts_at" label="Deadline (UTC)" type="datetime-local" required />
      </EditForm> : <p>Create an assignment in this course first.</p>}
      {deadlines.data?.map((row) => <EditorDetails key={row.assignment_id} title={assignmentOptions.find(([id]) => id === row.assignment_id)?.[1] ?? "Assignment"}>
        <EditForm operation="deadline" parent={cohort.id} related={row.assignment_id}>
          <EditorInput name="starts_at" label="Deadline (UTC)" type="datetime-local" value={row.due_at} required />
        </EditForm>
        <EditForm operation="deadline" parent={cohort.id} related={row.assignment_id} options={{ remove: "true" }} label="Remove deadline" />
      </EditorDetails>)}
    </EditorDetails>
    <EditorDetails title="Cohort announcements">
      <EditForm operation="announcement" parent={cohort.id} label="Create announcement"><AnnouncementFields /></EditForm>
      {announcements.data?.map((item) => <EditorDetails key={item.id} title={item.title}>
        <EditForm operation="announcement" id={item.id}><AnnouncementFields item={item} /></EditForm>
      </EditorDetails>)}
    </EditorDetails>
  </div>;
}

function ScheduleFields({ choices, item, attendee }: { choices: Option[]; attendee?:string|null;
  item?: Pick<Tables<"cohort_schedule_items">,"title"|"kind"|"lesson_id"|"starts_at"|"ends_at"|"status"> }) {
  return <>
    <EditorInput name="title" label="Session title" value={item?.title} required />
    <EditorSelect name="kind" label="Schedule item type" choices={[["session","Class"],["workshop","Workshop"],["milestone","Milestone"]]} value={item?.kind ?? "session"} />
    <EditorSelect name="related" label="Linked live lesson" choices={choices} value={item?.lesson_id} placeholder="No linked lesson" />
    <EditorInput name="starts_at" label="Start (UTC)" type="datetime-local" value={item?.starts_at} required />
    <EditorInput name="ends_at" label="End (UTC)" type="datetime-local" value={item?.ends_at} />
    <EditorInput name="join_url" label="Zoom attendee URL" type="url" value={attendee} /><Publication value={item?.status} />
  </>;
}

function ReleaseFields({ row }: { row?: Tables<"cohort_lesson_releases"> }) {
  return <>
    <EditorSelect name="rule" label="Release rule" choices={[["immediate","Immediate"],["date","Specific date"],["offset","Relative to cohort start"],["manual","Manual unlock"],["prerequisites","After lesson prerequisites"]]} value={row?.rule ?? "immediate"} />
    <EditorInput name="starts_at" label="Release date (UTC, specific-date rule)" type="datetime-local" value={row?.releases_at} />
    <EditorInput name="offset_days" label="Days from cohort start (relative rule)" type="number" min={-365} max={3650} value={row?.offset_days} />
  </>;
}

function AnnouncementFields({ item }: { item?: Tables<"announcements"> }) {
  return <>
    <EditorInput name="title" label="Announcement title" value={item?.title} required />
    <EditorText name="body" label="Announcement message" value={item?.body} required />
    <EditorInput name="starts_at" label="Publish at (UTC, blank for now)" type="datetime-local" value={item?.publishes_at} />
    <Publication value={item?.status} />
  </>;
}
