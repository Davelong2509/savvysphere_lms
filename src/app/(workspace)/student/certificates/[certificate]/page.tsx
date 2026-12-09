import { Award } from "lucide-react";
import { notFound } from "next/navigation";
import { ButtonLink, PageTitle, Panel } from "@/components/ui";
import { previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";
import { validUuid } from "@/features/auth/policy";

export default async function CertificatePage({ params }: { params: Promise<{ certificate: string }> }) {
  if (previewMode()) notFound();
  const user = await requireIdentity("student");
  const { certificate } = await params;
  if (!validUuid(certificate)) notFound();
  const { data, error } = await user.client.from("certificates")
    .select("recipient_name,course_title,verification_code,issued_at,enrolments!inner(student_id)")
    .eq("id", certificate).eq("enrolments.student_id", user.id).is("revoked_at", null).maybeSingle();
  if (error) throw new Error("Certificate unavailable");
  if (!data) notFound();
  return <div className="content-flow dashboard-live">
    <PageTitle title="My certificate"><ButtonLink href="/student" tone="secondary">Back to dashboard</ButtonLink></PageTitle>
    <Panel className="certificate-document">
      <Award aria-hidden="true" size={42} />
      <p className="eyebrow">SavvySphere Academy</p>
      <h2>Certificate of completion</h2>
      <p>Awarded to</p><strong>{data.recipient_name}</strong><p>for completing <b>{data.course_title}</b></p>
      <p>Issued {new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Europe/London" }).format(new Date(data.issued_at))}</p>
      <small className="break-anywhere">Certificate reference {data.verification_code}</small>
    </Panel>
  </div>;
}
