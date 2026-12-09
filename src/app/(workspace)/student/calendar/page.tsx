import { MemberLearning } from "@/components/member-learning";
import { previewMode } from "@/features/auth/config";
import { CalendarView } from "@/components/calendar";
import { PageTitle } from "@/components/ui";

export default function CalendarPage() {
  if (!previewMode()) return <MemberLearning view="calendar" />;
  return <><PageTitle eyebrow="Student workspace" title="Schedule" description="Plan for cohort workshops and assignment deadlines. Times follow your preview account’s time zone." /><CalendarView /></>;
}
