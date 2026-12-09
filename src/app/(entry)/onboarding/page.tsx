import { createHash } from "node:crypto";
import { ActionForm, PasswordField } from "@/components/auth-forms";
import { ButtonLink, PageTitle, Panel } from "@/components/ui";
import { acceptInvitation } from "@/features/auth/actions";
import { serviceClient } from "@/features/auth/client";
import { authConfig, previewMode } from "@/features/auth/config";
import { identity } from "@/features/auth/identity";
import { invitationToken } from "@/features/auth/policy";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const available = !previewMode() && authConfig() && process.env.SUPABASE_SECRET_KEY && invitationToken(token);
  const result = available && token
    ? await serviceClient().rpc("lms_invitation_state", { digest: createHash("sha256").update(token).digest("hex") })
    : null;
  const state = result?.data;
  const existingUser = state === "sign_in" && await identity();

  return <Panel className="confirmation"><PageTitle title="Academy invitation"
    description="Activate your approved enrolment to open your learning workspace." />
    {state === "sign_in" && !existingUser ? <ButtonLink href={`/sign-in?next=${encodeURIComponent(`/onboarding?token=${token}`)}`}>Sign in with your Academy account</ButtonLink> :
      state === "set_password" || state === "sign_in" ? <ActionForm action={acceptInvitation} label="Accept invitation">
        <input type="hidden" name="token" value={token} />
        {state === "set_password" && <PasswordField />}
      </ActionForm> : <p role="alert">This invitation is unavailable, expired or already used. Ask the Academy for a fresh link.</p>}
  </Panel>;
}
