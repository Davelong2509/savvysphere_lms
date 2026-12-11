import { ActionForm } from "@/components/auth-forms";
import { PageTitle, Panel, SectionTitle, DataTable } from "@/components/ui";
import { EditorInput, EditorSelect, EditorText } from "@/components/curriculum-form";
import { previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";
import { publishProgrammeAnnouncement, saveCommunicationSetting } from "@/features/communications/actions";
import { whatsAppConfig } from "@/features/communications/support";
import { notFound } from "next/navigation";

export default async function CommunicationsAdmin({ searchParams }: { searchParams: Promise<{ programme?: string }> }) {
  if (previewMode()) notFound();
  const { client } = await requireIdentity("admin");
  const query = await searchParams;
  const [programmes, template, delivery] = await Promise.all([
    client.from("programmes").select("id,title").eq("status", "published").order("title"),
    client.rpc("lms_certificate_template"),
    client.from("email_delivery_logs").select("id,template,status,attempt_count,last_error_code,created_at").order("created_at", { ascending: false }).limit(20),
  ]);
  const choices = (programmes.data ?? []).map(({ id, title }) => [id, title] as const);
  const current = choices.find(([id]) => id === query.programme);
  const config = await whatsAppConfig(current?.[0]);
  const t = template.data && !Array.isArray(template.data) && typeof template.data === "object" ? template.data : {};
  return <div className="dashboard-live content-flow">
    <PageTitle title="Communications and certificates" eyebrow="Academy administration" />
    <Panel className="content-panel"><SectionTitle title="Programme announcement" />
      <ActionForm action={publishProgrammeAnnouncement} label="Publish announcement">
        <EditorSelect name="programme" label="Programme" choices={choices} placeholder="Select a programme" required />
        <EditorInput name="headline" label="Title" required /><EditorText name="body" label="Announcement" required />
      </ActionForm>
    </Panel>
    <Panel className="content-panel"><SectionTitle title="Certificate template and requirements" />
      <ActionForm action={saveCommunicationSetting} label="Save certificate settings">
        <input name="setting" type="hidden" value="certificate" />
        <label><input name="enabled" type="checkbox" defaultChecked={t.enabled !== false} /> Enable certificate issuance</label>
        <EditorInput name="heading" label="Certificate heading" value={String(t.heading ?? "Certificate of completion")} required />
        <EditorInput name="signatory" label="Authorised signatory (optional)" value={String(t.signatory ?? "")} />
        <EditorInput name="signatory_title" label="Signatory title (optional)" value={String(t.signatory_title ?? "")} />
        <label className="field"><span>Signature PNG (optional, up to 96 KiB)</span><input type="file" name="signature" accept="image/png" /></label>
        {t.has_signature === true && <label><input type="checkbox" name="clear_signature" /> Remove saved signature from future certificates</label>}
        <EditorInput name="minimum" type="number" label="Minimum mark for every required assignment (%)" value={String(t.minimum_assignment ?? 0)} min={0} max={100} required />
      </ActionForm>
      <p>Issuance requires completed published lessons and passing assessments across the programme.</p>
    </Panel>
    <Panel className="content-panel"><SectionTitle title="WhatsApp support" />
      <ActionForm action={saveCommunicationSetting} label="Save WhatsApp defaults">
        <input name="setting" type="hidden" value="whatsapp" />
        <EditorInput name="number" label="Business number in international format" value={config?.number} />
        <EditorText name="enquiry" label="Default enquiry" value={config?.enquiry} />
        <EditorText name="payment" label="Payment confirmation message" value={config?.payment} />
        <p>Available payment placeholders are {"{name}"}, {"{programme}"} and {"{reference}"}.</p>
      </ActionForm>
      <form method="get" className="settings-form">
        <EditorSelect name="programme" label="Programme support message" choices={choices} value={current?.[0]} placeholder="Select a programme" />
        <button className="button button--secondary">Open message settings</button>
      </form>
      {current && <ActionForm action={saveCommunicationSetting} label="Save programme message" key={current[0]}>
        <input name="setting" type="hidden" value="whatsapp" /><input name="programme" type="hidden" value={current[0]} />
        <EditorText name="enquiry" label={`Enquiry message for ${current[1]}`} value={config?.programme_enquiry} />
      </ActionForm>}
    </Panel>
    <Panel className="content-panel"><SectionTitle title="Recent email activity" />
      {delivery.error ? <p>Delivery records are unavailable for this account.</p> : <DataTable caption="Recent email delivery" columns={["Template", "Status", "Attempts"]}
        rows={(delivery.data ?? []).map((row) => ({ key: row.id, cells: [row.template, row.last_error_code === "simulated" ? "Test capture" : row.status, row.attempt_count] }))} />}
    </Panel>
  </div>;
}
