import { SignInForm } from "@/components/sign-in";
import { ButtonLink, PageTitle, Panel } from "@/components/ui";

export default function SignInPage() {
  return <div className="sign-in-layout">
    <div className="entry-art" aria-hidden="true" />
    <Panel className="sign-in-panel">
      <PageTitle eyebrow="SavvySphere Academy" title="Sign in" description="Use the email address linked to your Academy enrolment." />
      <SignInForm />
      <div className="entry-alternative"><ButtonLink href="/student" tone="secondary">Explore the student preview</ButtonLink></div>
    </Panel>
  </div>;
}
