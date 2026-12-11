import Link from "next/link";
import { previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";
import { updateProfile } from "@/features/auth/actions";
import { ActionForm } from "@/components/auth-forms";
import { Field } from "@/components/ui";
import { SettingsForm } from "@/components/preview-interactions";
import { PageTitle, Panel, SectionTitle } from "@/components/ui";

export default async function SettingsPage() {
  if (!previewMode()) {
    const user = await requireIdentity();
    const { data: profile } = await user.client.from("profiles").select("display_name,time_zone").eq("id", user.id).maybeSingle();
    return <><PageTitle eyebrow="Account" title="Settings" description="Manage your Academy profile and sign-in security." />
      <Panel className="content-panel settings-panel"><SectionTitle title="Profile preferences" />
        <ActionForm action={updateProfile} label="Save profile">
          <Field id="display-name" name="display-name" label="Display name" defaultValue={profile?.display_name ?? ""} required maxLength={120} />
          <Field id="time-zone" name="time-zone" label="Time zone" defaultValue={profile?.time_zone ?? "Europe/London"}
            hint="Use an IANA time zone, for example Europe/London." required />
        </ActionForm>
        <Link className="text-link" href="/account/mfa">Manage authenticator</Link>
        <Link className="text-link" href="/settings/privacy">Privacy and your data</Link>
      </Panel>
    </>;
  }
  return <><PageTitle eyebrow="Account" title="Settings" description="Preview the controls for personal details and time zone preferences." />
    <Panel className="content-panel settings-panel"><SectionTitle title="Profile preferences" /><SettingsForm /></Panel>
  </>;
}
