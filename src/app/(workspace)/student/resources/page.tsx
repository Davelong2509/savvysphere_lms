import { MemberLearning } from "@/components/member-learning";
import { previewMode } from "@/features/auth/config";
import { ResourceList } from "@/components/learning";
import { PageTitle, Panel } from "@/components/ui";

export default function ResourcesPage() {
  if (!previewMode()) return <MemberLearning view="resources" />;
  return <><PageTitle eyebrow="Student workspace" title="Resources" description="Download sample worksheets and templates for the Data Governance Programme." />
    <Panel className="wide-content"><ResourceList /></Panel>
  </>;
}
