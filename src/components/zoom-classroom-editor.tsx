import { manageZoom } from "@/features/zoom/actions";
import { bunnySettings } from "@/features/video/bunny";
import type { Tables } from "@/lib/database.types";
import type { ReactNode } from "react";
import { ActionForm } from "./auth-forms";
import { EditorDetails, EditorInput, EditorSelect, EditorText, type Option } from "./curriculum-form";
import { ZoomManualUpload } from "./zoom-manual-upload";
import type { EditorClient } from "./curriculum-course";

function ZoomForm({ session,operation,label,recording,children }: {
  session:string;operation:string;label:string;recording?:string;children?:ReactNode;
}) {
  return <ActionForm action={manageZoom} label={label}>
    <input type="hidden" name="session" value={session} /><input type="hidden" name="operation" value={operation} />
    {recording && <input type="hidden" name="recording" value={recording} />}
    {children}
  </ActionForm>;
}

export async function ZoomClassroomEditor({ client, session, teachers, lessons, manager }: {
  client:EditorClient; session:Pick<Tables<"cohort_schedule_items">,"id"|"description"|"instructor_id"|"join_enabled"|"cancelled_at">;
  teachers:Option[];lessons:Option[];manager:boolean;
}) {
  const [workspace,jobs] = await Promise.all([
    client.rpc("lms_zoom_workspace",{target:session.id}).maybeSingle(),
    client.rpc("lms_zoom_recording_jobs",{target:session.id}),
  ]);
  if (workspace.error || jobs.error) throw new Error("Classroom controls are unavailable");
  const room=workspace.data;
  const result=room?.class_id
    ? await client.from("zoom_recordings").select("id,title,status,lesson_id,released_at,created_at").eq("live_class_id",room.class_id).order("created_at",{ascending:false})
    : {data:[],error:null};
  if (result.error) throw new Error("Classroom recordings are unavailable");
  const records=result.data ?? [];
  const automatic=new Map(jobs.data?.map(row=>[row.recording_id,row]));
  const meeting=room?.meeting_id;
  const integration=!!process.env.ZOOM_ACCOUNT_ID;
  return <EditorDetails title="Zoom classroom and recordings">
    <ZoomForm session={session.id} operation="details" label="Save classroom details">
      <EditorText name="description" label="Class description" value={session.description} />
      <EditorSelect name="instructor" label="Instructor shown to learners" placeholder="Show cohort instructors" value={session.instructor_id} choices={teachers} />
      <label><input type="checkbox" name="join_enabled" defaultChecked={session.join_enabled} /> Enable attendee access within the join window</label>
      {manager && <label><input type="checkbox" name="auto_publish" defaultChecked={room?.auto_publish ?? false} /> Automatically publish future processed imports</label>}
    </ZoomForm>
    {session.cancelled_at ? <><p>This class was cancelled.{room?.job_state && ` Zoom status: ${room.job_state}.`}</p>
      {meeting && room?.job_state==="failed" && <ZoomForm session={session.id} operation="cancel" label="Retry Zoom cancellation" />}</> : <>
      <p>{meeting ? `Connected Zoom meeting ${meeting}` : "No connected Zoom meeting."}
        {room?.job_state && ` · ${room.job_state}`}{room?.problem && ` · ${room.problem.replaceAll("_"," ")}`}</p>
      {integration && (meeting ? <>
        <ZoomForm session={session.id} operation="sync" label="Sync schedule to Zoom" />
        <ZoomForm session={session.id} operation="scan" label="Check Zoom for completed recordings" />
        <a className="text-link" href="https://zoom.us/meeting" target="_blank" rel="noopener noreferrer">Open Zoom host portal</a>
      </> : <>
        {room?.job_state!=="review" && <ZoomForm session={session.id} operation="create" label="Queue new Zoom meeting" />}
        <ZoomForm session={session.id} operation="associate" label="Associate existing Zoom meeting">
          <EditorInput name="meeting" label="Zoom meeting ID (digits only)" required />
        </ZoomForm>
      </>)}
      {!integration && <p>Use the attendee URL in the schedule editor while Zoom automation is awaiting configuration.</p>}
      <EditorDetails title="Cancel class">
        <p>Cancellation closes Academy joining. If Zoom is connected, the worker also cancels the provider meeting.</p>
        <ZoomForm session={session.id} operation="cancel" label="Confirm cancellation" />
      </EditorDetails>
      {manager && bunnySettings() && <ZoomManualUpload session={session.id} recordings={records.filter(row=>!automatic.has(row.id))} />}
    </>}
    {records.map((row)=>{
      const job=automatic.get(row.id);
      return <EditorDetails key={row.id} title={`${row.title} · ${row.released_at ? "published" : row.status}`}>
        {job && <p>Import {job.stage}{job.problem ? ` · ${job.problem.replaceAll("_"," ")}` : ""}</p>}
        {row.released_at && <a className="text-link" href={`/student/recordings/${row.id}`}>Open recording</a>}
        {manager && <>
          <ZoomForm session={session.id} operation="recording_edit" label="Save recording details" recording={row.id}>
            <EditorInput name="title" label="Recording title" value={row.title} required />
            <EditorSelect name="lesson" label="Linked lesson" placeholder="Calendar recording only" value={row.lesson_id} choices={lessons} />
          </ZoomForm>
          {job?.stage==="failed" && <ZoomForm session={session.id} operation="retry" label="Retry import" recording={row.id} />}
          {row.released_at ? <ZoomForm session={session.id} operation="unpublish" label="Unpublish recording" recording={row.id} />
            : row.status==="ready" && !session.cancelled_at && <ZoomForm session={session.id} operation="publish" label="Publish to cohort" recording={row.id} />}
        </>}
      </EditorDetails>;
    })}
  </EditorDetails>;
}
