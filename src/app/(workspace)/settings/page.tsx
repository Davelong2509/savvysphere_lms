import { SettingsForm } from "@/components/preview-interactions";
import { PageTitle, Panel, SectionTitle } from "@/components/ui";

export default function SettingsPage() {
  return <><PageTitle eyebrow="Account" title="Settings" description="Preview the controls for personal details and time zone preferences." />
    <Panel className="content-panel settings-panel"><SectionTitle title="Profile preferences" /><SettingsForm /></Panel>
  </>;
}
