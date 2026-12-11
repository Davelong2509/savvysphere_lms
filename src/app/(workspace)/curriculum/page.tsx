import Image from "next/image";
import { BookOpen, LibraryBig } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CurriculumOrder, CurriculumUpload } from "@/components/curriculum-controls";
import { EditForm, EditorDetails, EditorInput, EditorSelect, EditorText, Publication, type Option } from "@/components/curriculum-form";
import { CurriculumCourse } from "@/components/curriculum-course";
import { EmptyState, PageTitle, Panel, SectionTitle, Status } from "@/components/ui";
import { serviceClient } from "@/features/auth/client";
import { previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";
import { hasRole, validUuid } from "@/features/auth/policy";

export default async function CurriculumPage({ searchParams }: { searchParams: Promise<{ programme?: string; course?: string; cohort?: string; lesson?: string }> }) {
  if (previewMode()) notFound();
  const user = await requireIdentity();
  const manager = hasRole(user.context.role_codes, "admin");
  if (!manager && !hasRole(user.context.role_codes, "instructor")) redirect("/account/forbidden");
  const query = await searchParams;
  const client = user.client;

  let courseScope: string[] | null = null;
  if (!manager) {
    const [direct, scoped, programmesAssigned] = await Promise.all([
      client.from("course_instructors").select("course_id").eq("instructor_id", user.id),
      client.from("cohort_instructors").select("cohort_id").eq("instructor_id", user.id),
      client.from("programme_instructors").select("programme_id").eq("instructor_id", user.id),
    ]);
    const cohortIds = (scoped.data ?? []).map((record) => record.cohort_id);
    const programmeIds = (programmesAssigned.data ?? []).map((record) => record.programme_id);
    const [scopedCourses, programmeCourses] = await Promise.all([
      cohortIds.length ? client.from("cohorts").select("course_id").in("id", cohortIds) : { data: [] },
      programmeIds.length ? client.from("programme_courses").select("course_id").in("programme_id", programmeIds) : { data: [] },
    ]);
    courseScope = [...new Set([...(direct.data ?? []), ...(scopedCourses.data ?? []), ...(programmeCourses.data ?? [])].map((record) => record.course_id))];
  }
  const allCourses = client.from("courses").select("id,title,slug,summary,status").order("title");
  const [coursesResult, programmesResult] = await Promise.all([
    courseScope === null ? allCourses : courseScope.length ? allCourses.in("id", courseScope) : { data: [], error: null },
    manager ? client.from("programmes").select("id,title,slug,summary,status,cover_key").order("title") : { data: [], error: null },
  ]);
  if (coursesResult.error || programmesResult.error) throw new Error("Curriculum unavailable");
  const courses = coursesResult.data ?? [];
  const programmes = programmesResult.data ?? [];
  const chosenCourse = validUuid(query.course) ? courses.find((item) => item.id === query.course) : undefined;
  const programme = validUuid(query.programme) ? programmes.find((item) => item.id === query.programme) : undefined;
  if ((query.course && !chosenCourse) || (query.programme && !programme)) notFound();

  let instructors: Option[] = [];
  if (manager && (chosenCourse || programme) && process.env.SUPABASE_SECRET_KEY) {
    const { data: roles } = await serviceClient().from("user_roles").select("user_id").eq("role_code", "instructor");
    const ids = (roles ?? []).map((role) => role.user_id);
    if (ids.length) {
      const { data: people } = await client.from("profiles").select("id,display_name").in("id", ids).order("display_name");
      instructors = (people ?? []).map((person) => [person.id, person.display_name || person.id]);
    }
  }
  const { data: curriculumLinks } = programme ? await client.from("programme_courses").select("course_id,position")
    .eq("programme_id", programme.id).order("position") : { data: [] };
  const { data: programmeInstructors } = programme
    ? await client.from("programme_instructors").select("instructor_id").eq("programme_id", programme.id) : { data: [] };
  const programmeCourses = (curriculumLinks ?? []).flatMap(({ course_id }) => courses.filter((course) => course.id === course_id));
  const courseHref = (id: string) => `/curriculum?course=${id}${programme ? `&programme=${programme.id}` : ""}`;

  return <>
    <PageTitle eyebrow="Staff workspace" title="Curriculum editor" description="Build programmes, publish lessons and schedule cohort access." />
    <div className="builder-layout">
      <aside className="builder-navigation panel" aria-label="Curriculum views">
        <Link className="builder-home" href="/curriculum" aria-current={!programme&&!chosenCourse?"page":undefined}><LibraryBig size={18}/> Editor overview</Link>
        {manager && !!programmes.length && <details open><summary>Programmes</summary>{programmes.map(item=><Link key={item.id} href={`/curriculum?programme=${item.id}`} aria-current={programme?.id===item.id&&!chosenCourse?"page":undefined}><BookOpen size={16}/><span>{item.title}</span></Link>)}</details>}
        <details open><summary>{programme?"Programme courses":"Courses"}</summary>{(programme?programmeCourses:courses).map(item=><Link key={item.id} href={courseHref(item.id)} aria-current={chosenCourse?.id===item.id?"page":undefined}><BookOpen size={16}/><span>{item.title}</span></Link>)}</details>
      </aside>
    <div className="content-flow">
      {!programme && !chosenCourse && manager && <EditorDetails title="Create programme">
        <EditForm operation="programme" label="Create programme">
          <EditorInput name="title" label="Programme name" required /><EditorInput name="slug" label="URL slug" required />
          <EditorText name="summary" label="Programme description" /><Publication />
        </EditForm>
      </EditorDetails>}
      {programme && <Panel className="content-panel">
        <SectionTitle title={programme.title}><Status>{programme.status}</Status></SectionTitle>
        {!!programme.cover_key && <Image className="course-cover" src={`/api/curriculum-assets/cover/${programme.id}`} width={220} height={120} unoptimized alt="" />}
        <EditorDetails title="Programme details">
          <EditForm operation="programme" id={programme.id}>
            <EditorInput name="title" label="Programme name" value={programme.title} required />
            <EditorInput name="slug" label="URL slug" value={programme.slug} required />
            <EditorText name="summary" label="Programme description" value={programme.summary} /><Publication value={programme.status} />
          </EditForm>
          <CurriculumUpload kind="cover" parent={programme.id} label="Programme cover image" />
        </EditorDetails>
        <EditorDetails title="Programme instructors">
          {instructors.length ? <EditForm operation="programme_instructor" parent={programme.id} label="Assign programme instructor">
            <EditorSelect name="related" label="Instructor" choices={instructors} placeholder="Choose an instructor" required />
          </EditForm> : <p>Grant Instructor access in Administration first.</p>}
          {programmeInstructors?.map(({ instructor_id }) => <EditForm operation="programme_instructor" key={instructor_id} parent={programme.id}
            related={instructor_id} options={{ remove: "true" }} label={`Remove instructor: ${instructors.find(([id]) => id === instructor_id)?.[1] ?? instructor_id}`} />)}
        </EditorDetails>
        <EditorDetails title="Create course in programme">
          <EditForm operation="course" parent={programme.id} label="Create course">
            <EditorInput name="title" label="Course title" required /><EditorInput name="slug" label="URL slug" required />
            <EditorText name="summary" label="Course description" /><Publication />
          </EditForm>
        </EditorDetails>
        <EditorDetails title="Order programme courses">
          <CurriculumOrder key={programmeCourses.map((row) => row.id).join()} area="programme_courses" parent={programme.id} initial={programmeCourses} />
        </EditorDetails>
      </Panel>}
      {!chosenCourse && <Panel className="content-panel">
        <SectionTitle title={programme ? "Programme courses" : "Your courses"} />
        {(programme ? programmeCourses : courses).length ? <ul className="builder-course-list">
          {(programme ? programmeCourses : courses).map((course) => <li key={course.id}><Link href={courseHref(course.id)}><BookOpen size={18}/><strong>{course.title}</strong><Status>{course.status}</Status></Link></li>)}
        </ul> : <EmptyState title="No courses available" />}
      </Panel>}
      {chosenCourse && <CurriculumCourse client={client} manager={manager} course={chosenCourse} catalogue={courses}
        instructors={instructors} courseHref={courseHref(chosenCourse.id)} selectedLesson={query.lesson} selectedCohort={query.cohort} />}
    </div></div>
  </>;
}
