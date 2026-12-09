import { ButtonLink, EmptyState } from "@/components/ui";

export default function LessonNotFound() {
  return <EmptyState title="Lesson unavailable"><ButtonLink href="/student/courses">Return to my learning</ButtonLink></EmptyState>;
}
