import { MemberLearning } from "@/components/member-learning";
import { previewMode } from "@/features/auth/config";
import { ResourceList } from "@/components/learning";
import { PageTitle, Panel } from "@/components/ui";

export default async function ResourcesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; page?: string }> }) {
  const query = await searchParams;
  if (!previewMode()) return <MemberLearning view="resources" search={typeof query.q === "string" ? query.q : ""}
    category={typeof query.category === "string" ? query.category : ""} page={Math.min(10000, Math.max(1, Number.parseInt(query.page ?? "", 10) || 1))} />;
  return <><PageTitle eyebrow="Student workspace" title="Resources" description="Download sample worksheets and templates for the Data Governance Programme." />
    <Panel className="wide-content"><ResourceList /></Panel>
  </>;
}
