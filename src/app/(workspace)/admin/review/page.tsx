import { notFound } from "next/navigation";
import { MemberInstructor } from "@/components/member-instructor";
import { previewMode } from "@/features/auth/config";
import type { Query } from "@/features/dashboard/format";

export default async function CohortReviewPage({ searchParams }: { searchParams: Promise<Query> }) {
  if (previewMode()) notFound();
  return <MemberInstructor query={await searchParams} reviewing />;
}
