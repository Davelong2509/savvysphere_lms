import Link from "next/link";
import { BookOpen, PlayCircle, ClipboardCheck, Video } from "lucide-react";
import { notFound } from "next/navigation";
import { CurriculumOrder } from "./curriculum-controls";
import { EditForm, EditorDetails, EditorInput, EditorSelect, EditorText, Publication, type Option } from "./curriculum-form";
import { CurriculumLesson } from "./curriculum-lesson";
import { CohortFields, CurriculumCohort } from "./curriculum-cohort";
import { Panel, SectionTitle, Status } from "./ui";
import type { sessionClient } from "@/features/auth/client";
import { displayPrice } from "@/features/curriculum/pricing";
import type { Tables } from "@/lib/database.types";

export type EditorClient = Awaited<ReturnType<typeof sessionClient>>;
type Course = Pick<Tables<"courses">, "id" | "title" | "summary" | "status" | "slug">;

export async function CurriculumCourse({ client, manager, course, catalogue, instructors, courseHref, selectedLesson, selectedCohort }: {
  client: EditorClient; manager: boolean; course: Course; catalogue: Course[];
  instructors: Option[]; courseHref: string; selectedLesson?: string; selectedCohort?: string;
}) {
  const [modulesResult, lessonsResult, offeringsResult, cohortsResult, prerequisitesResult, assignedResult] = await Promise.all([
    client.from("modules").select("*").eq("course_id", course.id).order("position"),
    client.from("lessons").select("*").eq("course_id", course.id).order("position"),
    client.from("offerings").select("*").eq("course_id", course.id).order("created_at"),
    client.from("cohorts").select("*").eq("course_id", course.id).order("starts_at"),
    manager ? client.from("course_prerequisites").select("required_course_id").eq("course_id", course.id) : { data: [], error: null },
    manager ? client.from("course_instructors").select("instructor_id").eq("course_id", course.id) : { data: [], error: null },
  ]);
  if ([modulesResult, lessonsResult, offeringsResult, cohortsResult, prerequisitesResult, assignedResult].some((result) => result.error)) {
    throw new Error("Course details unavailable");
  }
  const modules = modulesResult.data ?? [];
  const lessons = lessonsResult.data ?? [];
  const offerings = offeringsResult.data ?? [];
  const cohorts = cohortsResult.data ?? [];
  const lesson = selectedLesson ? lessons.find((item) => item.id === selectedLesson) : undefined;
  const cohort = selectedCohort ? cohorts.find((item) => item.id === selectedCohort) : undefined;
  if ((selectedLesson && !lesson) || (selectedCohort && !cohort)) notFound();
  if (cohort) {
    const { data: allowed } = await client.rpc("lms_curriculum_scope", { area: "cohort", target: cohort.id });
    if (!allowed) notFound();
  }
  const { data: prices } = manager && offerings.length ? await client.from("course_prices")
    .select("id,offering_id,currency,amount_minor").eq("active", true).in("offering_id", offerings.map((offering) => offering.id)) : { data: [] };

  const choices: Option[] = catalogue.filter((item) => item.id !== course.id).map((item) => [item.id, item.title]);
  const draftLessonFields = <>
    <EditorInput name="title" label="Lesson title" required /><EditorSelect name="kind" label="Lesson type" choices={lessonKinds} value="text" />
    <EditorInput name="duration_minutes" label="Estimated minutes" type="number" min={1} max={1440} />
    <EditorText name="summary" label="Lesson description" /><EditorText name="body" label="Lesson content" /><Publication />
  </>;

  return <div className="content-flow">
    <Panel className="content-panel"><SectionTitle title={course.title}><Status>{course.status}</Status></SectionTitle>
      {(lesson || cohort) && <Link className="text-link" href={courseHref}>Back to course editor</Link>}
      {!lesson && !cohort && <>
        {manager && <>
          <EditorDetails title="Course details and prerequisites">
            <EditForm operation="course" id={course.id}>
              <EditorInput name="title" label="Course title" value={course.title} required /><EditorInput name="slug" label="URL slug" value={course.slug} required />
              <EditorText name="summary" label="Course description" value={course.summary} /><Publication value={course.status} />
            </EditForm>
            {choices.length > 0 && <EditForm operation="prerequisite" parent={course.id} options={{ area: "course" }} label="Add course prerequisite">
              <EditorSelect name="related" label="Required course" choices={choices} placeholder="Choose a course" required />
            </EditForm>}
            {prerequisitesResult.data?.map(({ required_course_id }) => <EditForm key={required_course_id} operation="prerequisite" parent={course.id}
              related={required_course_id} options={{ area: "course", remove: "true" }} label={`Remove requirement: ${choices.find(([id]) => id === required_course_id)?.[1] ?? "Course"}`} />)}
          </EditorDetails>
          <EditorDetails title="Course instructor access">
            {instructors.length ? <EditForm operation="course_instructor" parent={course.id} label="Assign course instructor">
              <EditorSelect name="related" label="Instructor" choices={instructors} placeholder="Choose an instructor" required />
            </EditForm> : <p>Grant Instructor access in Administration before assigning an instructor.</p>}
            {assignedResult.data?.map(({ instructor_id }) => <EditForm key={instructor_id} operation="course_instructor" parent={course.id}
              related={instructor_id} options={{ remove: "true" }} label={`Remove instructor: ${instructors.find(([id]) => id === instructor_id)?.[1] ?? instructor_id}`} />)}
          </EditorDetails>
          <EditorDetails title="Delivery, enrolment and pricing">
            <EditForm operation="offering" parent={course.id} label="Create offering"><OfferingFields /></EditForm>
            {offerings.map((offering) => <EditorDetails key={offering.id} title={`${offering.mode === "self_paced" ? "Self-paced" : "Instructor-led"} · ${offering.status}`}>
              <EditForm operation="offering" id={offering.id}><OfferingFields offering={offering} /></EditForm>
              <EditForm operation="price" parent={offering.id} label="Save price">
                <EditorInput name="currency" label="Currency (ISO code)" value="GBP" required />
                <EditorInput name="display_amount" label="Price amount (e.g. 25.00)" required />
              </EditForm>
              {prices?.filter((price) => price.offering_id === offering.id).map((price) => <p key={price.id}>{displayPrice(price.amount_minor, price.currency)}</p>)}
              {offering.mode === "instructor_led" && <EditForm operation="cohort" parent={offering.id} label="Create cohort"><CohortFields /></EditForm>}
            </EditorDetails>)}
          </EditorDetails>
        </>}
        <EditorDetails title="Create module">
          <EditForm operation="module" parent={course.id} label="Create module"><EditorInput name="title" label="Module title" required /><Publication /></EditForm>
        </EditorDetails>
        <EditorDetails title="Order modules"><CurriculumOrder key={modules.map((item) => item.id).join()} area="modules" parent={course.id} initial={modules} /></EditorDetails>
        {cohorts.length > 0 && <nav aria-label="Cohorts" className="editor-tabs">{cohorts.map((item) =>
          <Link key={item.id} className="text-link" href={`${courseHref}&cohort=${item.id}`}>{item.name}</Link>)}</nav>}
      </>}
    </Panel>
    {lesson ? <CurriculumLesson client={client} lesson={lesson} courseLessons={lessons} /> :
      cohort ? <CurriculumCohort client={client} cohort={cohort} manager={manager} lessons={lessons} instructors={instructors} /> :
        modules.map((module) => {
          const items = lessons.filter((entry) => entry.module_id === module.id);
          return <EditorDetails key={module.id} title={`${module.title} · ${module.status}`}>
            <EditForm operation="module" id={module.id}><EditorInput name="title" label="Module title" value={module.title} required /><Publication value={module.status} /></EditForm>
            <EditorDetails title="Create lesson"><EditForm operation="lesson" parent={module.id} label="Create lesson">{draftLessonFields}</EditForm></EditorDetails>
            <EditorDetails title="Order lessons"><CurriculumOrder key={items.map((item) => item.id).join()} area="lessons" parent={module.id} initial={items} /></EditorDetails>
            <nav aria-label={`${module.title} lesson editor`} className="builder-lesson-list">{items.map((item) => {const Icon=item.kind==="video"||item.kind==="recording"?PlayCircle:item.kind==="live"?Video:item.kind==="assessment"||item.kind==="assignment"?ClipboardCheck:BookOpen;return <Link key={item.id}
              href={`${courseHref}&lesson=${item.id}`}><Icon size={18}/><span>{item.title}</span><Status>{item.status}</Status></Link>})}</nav>
          </EditorDetails>;
        })}
  </div>;
}

const lessonKinds: Option[] = [["text","Text"],["video","Video"],["live","Live class"],["recording","Recorded class"],["assessment","Assessment"],["assignment","Assignment"]];

function OfferingFields({ offering }: { offering?: Tables<"offerings"> }) {
  return <>
    {!offering && <EditorSelect name="mode" label="Delivery model" choices={[["self_paced","Self-paced"],["instructor_led","Instructor-led"]]} value="self_paced" />}
    <EditorSelect name="manual" label="Enrolment approval" choices={[["true","Manual approval"],["false","Automatic when payment is verified"]]}
      value={String(offering?.manual_approval_required ?? true)} />
    <EditorInput name="access_days" label="Access duration in days (blank for no expiry)" type="number" min={1} max={3650} value={offering?.access_days} />
    <Publication value={offering?.status} />
  </>;
}
