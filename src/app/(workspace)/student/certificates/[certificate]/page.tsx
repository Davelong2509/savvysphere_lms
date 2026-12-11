import { Award } from "lucide-react";
import { notFound } from "next/navigation";
import { ButtonLink, PageTitle, Panel } from "@/components/ui";
import { previewMode } from "@/features/auth/config";
import { ownedCertificate } from "@/features/certificates/record";

export default async function CertificatePage({ params }: { params: Promise<{ certificate: string }> }) {
  if (previewMode()) notFound();
  const { certificate } = await params;
  const data = await ownedCertificate(certificate);
  if (!data) notFound();
  return <div className="content-flow dashboard-live">
    <PageTitle title="My certificate"><ButtonLink href="/student" tone="secondary">Back to dashboard</ButtonLink></PageTitle>
    <Panel className="certificate-document">
      <Award aria-hidden="true" size={42} />
      <p className="eyebrow">SavvySphere Academy</p>
      <h2>{data.certificate_heading}</h2>
      <p>Awarded to</p><strong>{data.recipient_name}</strong><p>for completing <b>{data.course_title}</b></p>
      <p>{data.completed_at ? "Completed" : "Issued"} {new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Europe/London" }).format(new Date(data.completed_at ?? data.issued_at))}</p>
      {data.signatory && <p>{data.signatory}{data.signatory_title ? ` · ${data.signatory_title}` : ""}</p>}
      <div className="actions-row">
        <a className="button button--primary" href={`/api/certificates/${certificate}`}>Download PDF</a>
        <ButtonLink href={`/verify/${data.verification_code}`} tone="secondary">Verify certificate</ButtonLink>
      </div>
      <small className="break-anywhere">Certificate reference {data.verification_code}</small>
    </Panel>
  </div>;
}
