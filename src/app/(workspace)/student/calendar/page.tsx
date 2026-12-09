import { CalendarView } from "@/components/calendar";
import { PageTitle } from "@/components/ui";

export default function CalendarPage() {
  return <><PageTitle eyebrow="Student workspace" title="Schedule" description="Plan for cohort workshops and assignment deadlines. Times follow your preview account’s time zone." /><CalendarView /></>;
}
