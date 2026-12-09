import { previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";
import { ReceiptText } from "lucide-react";
import { ButtonLink, PageTitle, Panel, Status } from "@/components/ui";

export default async function PaymentConfirmationPage() {
  if (!previewMode()) {
    await requireIdentity("student");
    return <Panel className="confirmation"><PageTitle title="Payment confirmation" description="Contact the Academy for payment and enrolment enquiries." /><ButtonLink href="/student">Return to workspace</ButtonLink></Panel>;
  }
  return <Panel className="confirmation">
    <span className="tile-icon"><ReceiptText size={26} aria-hidden="true" /></span>
    <PageTitle eyebrow="Sample order DEMO-1042" title="Payment confirmation" description="This is a sample confirmation. No payment has been taken." />
    <dl className="confirmation-status"><div><dt>Payment status</dt><dd><Status tone="positive">Sample payment received</Status></dd></div>
      <div><dt>Enrolment status</dt><dd><Status tone="plum">Awaiting approval</Status></dd></div></dl>
    <p>In the live system, the Academy will email access instructions after approval.</p>
    <ButtonLink href="/student">Return to workspace</ButtonLink>
  </Panel>;
}
