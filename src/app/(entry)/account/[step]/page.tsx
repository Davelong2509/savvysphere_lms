import { notFound, redirect } from "next/navigation";
import { ActionForm, EmailField, MfaChallenge, MfaSetup, PasswordField } from "@/components/auth-forms";
import { Button, ButtonLink, PageTitle, Panel } from "@/components/ui";
import { confirmEmail, forgotPassword, removeMfa, resetPassword, signOut } from "@/features/auth/actions";
import { authConfig, previewMode } from "@/features/auth/config";
import { identity } from "@/features/auth/identity";
import { signInContinuation } from "@/features/auth/policy";

type Props = { params: Promise<{ step: string }>; searchParams: Promise<Record<string, string | undefined>> };

export default async function AccountPage({ params, searchParams }: Props) {
  const { step } = await params;
  const query = await searchParams;
  if (previewMode()) redirect("/sign-in");

  if (step === "suspended" || step === "forbidden" || step === "sign-out-error") {
    const message = step === "suspended" ? "This account is suspended. Contact the Academy for help."
      : step === "forbidden" ? "Your account does not have access to this area."
        : "Your session could not be closed. Try signing out again.";
    return <Panel className="confirmation"><PageTitle title="Account access" description={message} />
      <form action={signOut}><Button type="submit">Sign out</Button></form>
    </Panel>;
  }

  if (step === "register") redirect("/checkout");
  if (!authConfig()) redirect("/sign-in");

  if (step === "mfa") {
    const user = await identity();
    if (!user) redirect("/sign-in");
    if (user.context.suspended) redirect("/account/suspended");
    const { data, error } = await user.client.auth.mfa.listFactors();
    const factors = data?.totp.filter((factor) => factor.status === "verified") ?? [];
    const next = signInContinuation(query.next);
    const isAdmin = user.context.role_codes.some((role) => role === "admin" || role === "super_admin");
    return <Panel className="confirmation"><PageTitle title="Authenticator" description="Use a time-based code to protect your account." />
      {error ? <p role="alert">Authenticators could not be loaded. Refresh to try again.</p> :
        factors.length && !user.context.aal2 ? factors.map((factor) => <MfaChallenge key={factor.id} factorId={factor.id} next={next} />) :
          factors.length ? <>
            <p>Authenticator verified for this session.</p>
            {!isAdmin && factors.map((factor) => <ActionForm label="Remove authenticator" action={removeMfa} key={factor.id}>
              <input type="hidden" name="factor" value={factor.id} />
            </ActionForm>)}
            <ButtonLink href="/settings" tone="secondary">Account settings</ButtonLink>
          </> : <MfaSetup next={next} />}
      <form action={signOut}><Button type="submit" tone="secondary">Sign out</Button></form>
    </Panel>;
  }

  const forms = {
    "forgot-password": { title: "Forgot password", message: "Request a reset link for the email address registered with the Academy.", action: forgotPassword, label: "Send reset link", email: true, password: false },
    "reset-password": { title: "Set a new password", message: "Use the link from your reset email to set a new password.", action: resetPassword, label: "Change password", email: false, password: true },
    confirm: { title: "Confirm your email", message: "Confirm that this email address belongs to you.", action: confirmEmail, label: "Confirm email", email: false, password: false },
  };
  if (!Object.hasOwn(forms, step)) notFound();
  const entry = forms[step as keyof typeof forms];
  const token = query.token_hash;
  const code = query.code;
  const needsToken = step === "confirm" || step === "reset-password";
  const hasRecoveryToken = typeof token === "string" && /^[A-Za-z0-9_-]{20,160}$/.test(token);
  const hasRecoveryCode = step === "reset-password" && typeof code === "string" && /^[A-Za-z0-9_-]{20,512}$/.test(code);
  return <Panel className="confirmation"><PageTitle title={entry.title} description={entry.message} />
    {needsToken && !(step === "reset-password" ? hasRecoveryToken || hasRecoveryCode : hasRecoveryToken) ? <p role="alert">Open the link from your email to continue.</p> :
      <ActionForm action={entry.action} label={entry.label}>
        {needsToken && hasRecoveryToken && <input type="hidden" name="token" value={token} />}
        {needsToken && hasRecoveryCode && <input type="hidden" name="code" value={code} />}
        {entry.email && <EmailField />}
        {entry.password && <PasswordField />}
      </ActionForm>}
    <ButtonLink href="/sign-in" tone="secondary">Back to sign in</ButtonLink>
  </Panel>;
}
