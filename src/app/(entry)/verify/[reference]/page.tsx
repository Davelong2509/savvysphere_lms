import { ShieldCheck } from "lucide-react";
import { notFound } from "next/navigation";
import { PageTitle, Panel, Status } from "@/components/ui";
import { validUuid } from "@/features/auth/policy";
import { publicCommunicationClient } from "@/features/communications/support";

export const dynamic = "force-dynamic";
export const metadata = { title: "Certificate verification | SavvySphere Academy", robots: { index: false, follow: false } };

export default async function VerifyCertificate({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  if (!validUuid(reference)) notFound();
  const client = publicCommunicationClient();
  if (!client) return <Panel className="confirmation"><PageTitle title="Certificate verification" description="Verification is temporarily unavailable." /></Panel>;
  const { data, error } = await client.rpc("lms_verify_certificate", { reference }).maybeSingle();
  if (error) throw new Error("Certificate verification unavailable");
  if (!data) notFound();
  const valid = data.state === "valid";
  return <Panel className="confirmation content-flow">
    <ShieldCheck size={30} aria-hidden="true" />
    <PageTitle eyebrow="SavvySphere Academy" title="Certificate verification" />
    <Status tone={valid ? "positive" : "plum"}>{valid ? "Valid certificate" : "Certificate revoked"}</Status>
    <dl className="confirmation-status">
      <div><dt>Reference</dt><dd className="break-anywhere">{reference}</dd></div>
      {valid && <>
        <div><dt>Completed learning</dt><dd>{data.title}</dd></div>
        <div><dt>Learner initials</dt><dd>{data.initials}</dd></div>
        <div><dt>Completion date</dt><dd>{data.completed_on}</dd></div>
      </>}
    </dl>
  </Panel>;
}
