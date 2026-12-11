"use client";

import { useActionState, type ReactNode } from "react";
import type { FormResult } from "@/features/auth/actions";
import { enrolMfa, verifyMfa } from "@/features/auth/actions";
import { Button, ErrorState, Field } from "./ui";

type Action = (state: FormResult, fields: FormData) => Promise<FormResult>;

export function FormFeedback({ result }: { result: FormResult }) {
  return <>{result.error && <ErrorState>{result.error}</ErrorState>}{result.notice && <p className="inline-notice" role="status">{result.notice}</p>}</>;
}

export function ActionForm({ action, label, children, disabled = false }: { action: Action; label: string; children?: ReactNode; disabled?: boolean }) {
  const [result, submit, pending] = useActionState(action, {});
  return <form action={submit} className="settings-form">
    {children}
    <Button type="submit" disabled={pending || disabled}>{pending ? "Please wait" : label}</Button>
    <FormFeedback result={result} />
    {result.onboardingLink && <label className="field">
      Onboarding link for {result.onboardingRecipient}
      <input type="text" value={result.onboardingLink} readOnly onFocus={(event) => event.currentTarget.select()} />
    </label>}
  </form>;
}

export function EmailField({ id = "auth-email" }: { id?: string }) {
  return <Field id={id} name="email" label="Email address" type="email" autoComplete="email" required maxLength={254} />;
}

export function PasswordField({ current = false }: { current?: boolean }) {
  return <Field id="auth-password" name="password" label={current ? "Password" : "New password"}
    type="password" autoComplete={current ? "current-password" : "new-password"}
    hint={current ? undefined : "Use at least 12 characters."} required minLength={current ? undefined : 12} maxLength={72} />;
}

export function MfaSetup({ next }: { next?: string }) {
  const [setup, start, pending] = useActionState(enrolMfa, {});
  return <>
    {setup.factorId && setup.secret ? <div className="content-flow">
      <p>Add a time-based account in your authenticator app and enter this setup key.</p>
      <code className="token-display">{setup.secret}</code>
      <MfaChallenge factorId={setup.factorId} next={next} />
    </div> : <form action={start} className="settings-form">
      <Button type="submit" disabled={pending}>{pending ? "Please wait" : "Set up authenticator"}</Button>
      <FormFeedback result={setup} />
    </form>}
  </>;
}

export function MfaChallenge({ factorId, next }: { factorId: string; next?: string }) {
  return <ActionForm action={verifyMfa} label="Verify code">
    <input type="hidden" name="factor" value={factorId} />
    {next && <input type="hidden" name="next" value={next} />}
    <Field id={`mfa-${factorId}`} name="code" label="Authenticator code" autoComplete="one-time-code"
      inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required />
  </ActionForm>;
}
