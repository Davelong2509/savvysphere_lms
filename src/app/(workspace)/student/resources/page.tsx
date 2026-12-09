import { ResourceList } from "@/components/learning";
import { PageTitle, Panel } from "@/components/ui";

export default function ResourcesPage() {
  return <><PageTitle eyebrow="Student workspace" title="Resources" description="Download sample worksheets and templates for the Data Governance Programme." />
    <Panel className="wide-content"><ResourceList /></Panel>
  </>;
}
