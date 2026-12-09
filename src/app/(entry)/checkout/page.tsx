import { previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";
import { CreditCard, ShieldCheck } from "lucide-react";
import { ButtonLink, PageTitle, Panel, SectionTitle, Status } from "@/components/ui";
import { programmes } from "@/features/preview/data";

export default async function CheckoutPage() {
  if (!previewMode()) {
    await requireIdentity("student");
    return <Panel className="confirmation"><PageTitle title="Programme checkout" description="Contact the Academy for payment and enrolment enquiries." /><ButtonLink href="/student">Return to workspace</ButtonLink></Panel>;
  }
  const programme = programmes.governance;
  const amount = new Intl.NumberFormat("en-GB", { style: "currency", currency: programme.currency }).format(programme.amountMinor / 100);
  return <>
    <PageTitle eyebrow="Enrolment preview" title="Programme checkout" description="Review the programme, payment amount and enrolment steps." />
    <div className="checkout-layout">
      <Panel className="content-panel"><SectionTitle title="Your programme" />
        <div className="checkout-programme"><span className="tile-icon"><ShieldCheck size={26} aria-hidden="true" /></span><div><h3>{programme.title}</h3><p>Instructor-led · December 2026 cohort</p></div></div>
        <p>Access opens after the Academy approves your enrolment. Payment and approval have separate statuses.</p>
      </Panel>
      <Panel className="content-panel checkout-summary"><SectionTitle title="Order summary" />
        <div className="totals"><span>Sample total</span><strong>{amount}</strong></div>
        <p><Status tone="plum">Preview only</Status></p>
        <p>This review uses a sample price. Payment details are not requested here.</p>
        <ButtonLink href="/payment-confirmation"><CreditCard size={18} aria-hidden="true" /> Preview payment confirmation</ButtonLink>
      </Panel>
    </div>
  </>;
}
