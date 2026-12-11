import { categories } from "@/features/curriculum/resource-categories";
import { BunnyVideoEditor } from "./bunny-video-editor";
import { bunnySettings, lessonVideos } from "@/features/video/bunny";
import { CurriculumUpload } from "./curriculum-controls";
import { EditForm, EditorDetails, EditorInput, EditorSelect, EditorText, Publication, type Option } from "./curriculum-form";
import { ButtonLink, Panel, SectionTitle } from "./ui";
import type { EditorClient } from "./curriculum-course";
import type { Tables } from "@/lib/database.types";

const lessonKinds: Option[] = [["text","Text"], ["video","Video"], ["live","Live class"], ["recording","Recorded class"], ["assessment","Assessment"], ["assignment","Assignment"]];

export async function CurriculumLesson({ client, lesson, courseLessons }: {
  client: EditorClient; lesson: Tables<"lessons">; courseLessons: Tables<"lessons">[];
}) {
  const [resources, media, prerequisites, assessments, assignments, programmes, cohorts] = await Promise.all([
    client.from("learning_resources").select("*").eq("lesson_id", lesson.id).order("title"),
    client.from("lesson_media").select("lesson_id").eq("lesson_id", lesson.id).maybeSingle(),
    client.from("lesson_prerequisites").select("required_lesson_id").eq("lesson_id", lesson.id),
    client.from("assessments").select("*").eq("lesson_id", lesson.id).order("title"),
    client.from("assignments").select("*").eq("lesson_id", lesson.id).order("title"),
    client.from("programme_courses").select("programme_id,programmes(title)").eq("course_id", lesson.course_id),
    client.from("cohorts").select("id,name").eq("course_id", lesson.course_id),
  ]);
  if ([resources, media, prerequisites, assessments, assignments, programmes, cohorts].some((item) => item.error)) throw new Error("Lesson editor unavailable");
  const hosting = bunnySettings();
  const assets = hosting ? (await lessonVideos(lesson.id, hosting.provider)).map(item => item.video_assets) : [];
  const options: Option[] = courseLessons.filter((entry) => entry.id !== lesson.id).map((entry) => [entry.id, entry.title]);
  return <div className="content-flow">
    <Panel className="content-panel"><SectionTitle title={lesson.title}><ButtonLink href={`/learn/${lesson.id}?preview=1`} tone="secondary">Preview lesson</ButtonLink></SectionTitle>
      <EditForm operation="lesson" id={lesson.id}>
        <EditorInput name="title" label="Lesson title" value={lesson.title} required />
        <EditorSelect name="kind" label="Lesson type" choices={lessonKinds} value={lesson.kind} />
        <EditorInput name="duration_minutes" label="Estimated minutes" type="number" min={1} max={1440} value={lesson.duration_minutes} />
        <EditorText name="summary" label="Lesson description" value={lesson.summary} />
        <EditorText name="body" label="Lesson content" value={lesson.body} /><Publication value={lesson.status} />
      </EditForm>
    </Panel>
    <EditorDetails title="Lesson prerequisites">
      {options.length ? <EditForm operation="prerequisite" parent={lesson.id} options={{ area: "lesson" }} label="Add lesson prerequisite">
        <EditorSelect name="related" label="Required lesson" choices={options} placeholder="Choose a lesson" required />
      </EditForm> : <p>Add another lesson to create a prerequisite.</p>}
      {prerequisites.data?.map(({ required_lesson_id }) => <EditForm key={required_lesson_id} operation="prerequisite" parent={lesson.id} related={required_lesson_id}
        options={{ area: "lesson", remove: "true" }} label={`Remove requirement: ${options.find(([id]) => id === required_lesson_id)?.[1] ?? "Lesson"}`} />)}
    </EditorDetails>
    <EditorDetails title="Video and recorded class media">
      {media.data && <p>A legacy private video is attached. A ready Bunny Stream video will take precedence.</p>}
      {hosting ? <BunnyVideoEditor lesson={lesson.id} assets={assets} /> : <p>Bunny Stream has not been configured for this environment.</p>}
    </EditorDetails>
    <EditorDetails title="Downloadable resources">
      <CurriculumUpload kind="resource" parent={lesson.id} label="Upload supporting material" />
      {resources.data?.map((resource) => <EditorDetails key={resource.id} title={resource.title}>
        <EditForm operation="resource" id={resource.id} parent={lesson.id}>
          <EditorInput name="title" label="Resource title" value={resource.title} required /><Publication value={resource.status} />
          <EditorSelect name="assignment_id" label="Attach to assignment" value={resource.assignment_id}
            placeholder="General lesson resource" choices={(assignments.data ?? []).map((row) => [row.id, row.title])} />
          <EditorSelect name="category" label="Category" value={resource.category} choices={categories.map((name) => [name, name])} />
          <EditorText name="summary" label="Description" value={resource.description} />
          <EditorSelect name="resource_scope" label="Visibility (administrators can widen access)" value={resource.scope}
            choices={[["lesson","Released lesson"],["global","All eligible learners"],["programme","Specific programme"],["cohort","Specific cohort"]]} />
          <EditorSelect name="related" label="Programme or cohort for restricted visibility" value={resource.programme_id ?? resource.cohort_id}
            placeholder="Choose a programme or cohort" choices={[
              ...(programmes.data ?? []).map((row): Option => [row.programme_id, `Programme: ${row.programmes?.title ?? row.programme_id}`]),
              ...(cohorts.data ?? []).map((row): Option => [row.id, `Cohort: ${row.name}`]),
            ]} />
        </EditForm>
      </EditorDetails>)}
    </EditorDetails>
    <EditorDetails title="Assessments">
      <EditForm operation="assessment" parent={lesson.id} label="Create assessment"><AssessmentFields /></EditForm>
      {assessments.data?.map((assessment) => <AssessmentEditor key={assessment.id} client={client} assessment={assessment} />)}
    </EditorDetails>
    <EditorDetails title="Assignments">
      <EditForm operation="assignment" parent={lesson.id} label="Create assignment"><AssignmentFields /></EditForm>
      {assignments.data?.map((assignment) => <EditorDetails key={assignment.id} title={assignment.title}>
        <EditForm operation="assignment" id={assignment.id}><AssignmentFields assignment={assignment} /></EditForm>
      </EditorDetails>)}
    </EditorDetails>
  </div>;
}

function AssessmentFields({ assessment }: { assessment?: Tables<"assessments"> }) {
  return <>
    <EditorInput name="title" label="Assessment title" value={assessment?.title} required />
    <EditorText name="body" label="Instructions" value={assessment?.instructions} />
    <EditorInput name="pass_percent" label="Pass mark (%)" type="number" min={0} max={100} value={assessment?.pass_percent ?? 70} />
    <EditorInput name="max_attempts" label="Attempt limit (blank for unlimited)" type="number" min={1} max={32767} value={assessment?.max_attempts} />
    <EditorInput name="time_limit_minutes" label="Time limit in minutes (optional)" type="number" min={1} max={480} value={assessment?.time_limit_minutes} />
    <EditorInput name="due_at" label="Deadline in UTC (optional)" type="datetime-local" value={assessment?.due_at} />
    <Publication value={assessment?.status} />
  </>;
}

function AssignmentFields({ assignment }: { assignment?: Tables<"assignments"> }) {
  return <>
    <EditorInput name="title" label="Assignment title" value={assignment?.title} required />
    <EditorText name="body" label="Assignment instructions" value={assignment?.instructions} required />
    <EditorText name="rubric" label="Grading rubric" value={assignment?.rubric} />
    <EditorInput name="due_at" label="Default deadline in UTC (optional)" type="datetime-local" value={assignment?.due_at} />
    <EditorSelect name="allow_zip" label="Allow ZIP submissions" choices={[["false","No"],["true","Yes"]]} value={String(assignment?.allow_zip ?? false)} />
    <Publication value={assignment?.status} />
  </>;
}

async function AssessmentEditor({ client, assessment }: { client: EditorClient; assessment: Tables<"assessments"> }) {
  const [{ data: questions }, { data: answers }, { count }] = await Promise.all([
    client.from("quiz_questions").select("id,prompt,points,kind,quiz_options(id,label,position)").eq("assessment_id", assessment.id).order("position"),
    client.rpc("lms_editor_answer_keys", { target: assessment.id }),
    client.from("quiz_attempts").select("id",{ count: "exact", head: true }).eq("assessment_id", assessment.id),
  ]);
  return <EditorDetails title={assessment.title}>
    <EditForm operation="assessment" id={assessment.id}><AssessmentFields assessment={assessment} /></EditForm>
    {!count && <EditForm operation="question" parent={assessment.id} label="Add question"><QuestionFields /></EditForm>}
    {!!count && <p>Questions can be reviewed here. Create another assessment to change submitted questions.</p>}
    {questions?.map((question) => {
      const options = [...question.quiz_options].sort((a, b) => a.position - b.position);
      const correct = new Set(answers?.filter((key) => key.question_id === question.id).map((key) => key.option_id));
      const answerNumbers = options.flatMap((option, index) => correct.has(option.id) ? [index + 1] : []).join(", ");
      return <EditorDetails key={question.id} title={question.prompt}>
        {count ? <ol>{options.map((option, index) => <li key={option.id}>{index + 1}. {option.label}{correct.has(option.id) ? " (correct)" : ""}</li>)}</ol> :
          <>
            <EditForm operation="question" id={question.id}>
              <QuestionFields prompt={question.prompt} points={question.points} choices={options.map((option) => option.label).join("\n")} answer={answerNumbers} kind={question.kind} />
            </EditForm>
            <EditForm operation="question" id={question.id} options={{ remove: "true" }} label="Remove question" />
          </>}
      </EditorDetails>;
    })}
  </EditorDetails>;
}

function QuestionFields({ prompt, points, choices, answer, kind }: { prompt?: string; points?: number; choices?: string; answer?: string; kind?: string }) {
  return <>
    <EditorInput name="title" label="Question prompt" value={prompt} required />
    <EditorInput name="points" label="Points" value={points ?? 1} type="number" min={1} required />
    <EditorSelect name="question_kind" label="Question type" value={kind ?? "single"}
      choices={[["single","Multiple choice"],["multiple","Multiple answer"],["boolean","True or false"],
        ["short","Short answer"],["written","Written response"],["case_study","Case study"]]} />
    <EditorText name="choices" label="Choice options (2 to 6, one per line)" value={choices} />
    <EditorInput name="answer" label="Correct option numbers, separated by commas" value={answer} />
    <p>For true or false, use 1 for true or 2 for false. Leave options and answer numbers blank for manually marked questions.</p>
  </>;
}
