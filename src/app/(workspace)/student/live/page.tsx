import { MemberLearning } from "@/components/member-learning";
import { previewMode } from "@/features/auth/config";
import { PageTitle, Panel, EmptyState, SectionTitle } from "@/components/ui";
import { ScheduleItem } from "@/components/preview-interactions";
import { schedule } from "@/features/preview/data";

export default function LiveClassesPage(){
  if(!previewMode()) return <MemberLearning view="live"/>;
  return <><PageTitle title="Live classes" description="Design preview · cohort sessions and recordings"/><div className="content-flow">
    <Panel className="content-panel"><SectionTitle title="Cohort workshops"/>{schedule.filter(event=>event.format==="Live workshop").map(event=><ScheduleItem event={event} key={event.id}/>)}</Panel>
    <Panel className="content-panel"><SectionTitle title="Class recordings"/><EmptyState title="No sample recordings"/></Panel>
  </div></>;
}
