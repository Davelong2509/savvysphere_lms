import Link from "next/link";
import { SignInForm } from "@/components/sign-in";
import { ActionForm, EmailField, PasswordField } from "@/components/auth-forms";
import { ButtonLink, PageTitle, Panel } from "@/components/ui";
import { signIn } from "@/features/auth/actions";
import { authConfig, previewMode } from "@/features/auth/config";
import { signInContinuation } from "@/features/auth/policy";

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const preview = previewMode();
  const next = signInContinuation(params.next);
  return <div className="sign-in-layout">
    <div className="entry-art entry-art--editorial">
      <div className="entry-art-copy"><span className="entry-art-index">Professional learning</span><p>Build skills.<br/>Shape your future.</p><small>Learn on your terms.</small></div>
    </div>
    <Panel className="sign-in-panel">
      <PageTitle eyebrow="SavvySphere Academy" title="Sign in" description="Use the email address linked to your Academy enrolment." />
      {preview ? <>
        <SignInForm />
        <div className="entry-alternative"><ButtonLink href="/student" tone="secondary">Explore the student preview</ButtonLink></div>
      </> : authConfig() ? <>
        {(params.verified === "1" || params.reset === "1") && <p className="inline-notice" role="status">{params.verified === "1" ? "Email confirmed. Sign in to continue." : "Password changed. Sign in with your new password."}</p>}
        <ActionForm action={signIn} label="Sign in">
          {next && <input type="hidden" name="next" value={next} />}
          <EmailField /><PasswordField current />
        </ActionForm>
        <div className="entry-alternative account-links"><Link className="text-link" href="/account/forgot-password">Forgot your password?</Link><Link className="text-link" href="/checkout">Browse programmes</Link></div>
      </> : <p className="inline-notice" role="status">Authentication is awaiting Academy configuration.</p>}
    </Panel>
  </div>;
}
