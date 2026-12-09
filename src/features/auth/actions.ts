"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { accountOrigin, authConfig, previewMode } from "./config";
import { serviceClient, sessionClient } from "./client";
import { identity, requireIdentity } from "./identity";
import { dashboardFor, invitationToken, onboardingContinuation, passwordValid, validEmail, validUuid } from "./policy";

export type FormResult = { error?: string; notice?: string; factorId?: string; secret?: string };
const unavailable = { error: "Authentication is unavailable. Contact the Academy." };
const invalidLink = { error: "This link is invalid, expired or already used. Request another link." };

async function publicAuth() {
  if (previewMode() || !authConfig()) return null;
  return sessionClient();
}

async function logLogin(userId: string) {
  if (!process.env.SUPABASE_SECRET_KEY) return;
  await serviceClient().from("audit_logs").insert({ actor_id: userId, action: "account.signed_in", entity_type: "profile", entity_id: userId });
}

export async function signIn(_state: FormResult, form: FormData): Promise<FormResult> {
  const client = await publicAuth();
  if (!client) return unavailable;
  const email = validEmail(form.get("email"));
  const password = form.get("password");
  if (!email || typeof password !== "string" || !password || new TextEncoder().encode(password).length > 72) {
    return { error: "Enter a valid email address and password." };
  }
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: "Sign-in failed. Check your details or reset your password." };
  const { data: context } = await client.rpc("lms_auth_context").maybeSingle();
  if (!context || context.suspended) {
    await client.auth.signOut({ scope: "local" });
    return { error: "This account cannot open the Academy. Contact support if you need help." };
  }
  await logLogin(data.user.id);
  const next = onboardingContinuation(form.get("next"));
  if (context.strong_required && !context.aal2) {
    redirect(next ? `/account/mfa?next=${encodeURIComponent(next)}` : "/account/mfa");
  }
  redirect(next ?? dashboardFor(context.role_codes));
}

export async function register(_state: FormResult, form: FormData): Promise<FormResult> {
  const client = await publicAuth();
  if (!client) return unavailable;
  const email = validEmail(form.get("email"));
  const password = form.get("password");
  if (!email || !passwordValid(password)) return { error: "Enter a valid email address and a password of at least 12 characters (72 bytes maximum)." };
  let origin: string;
  try { origin = accountOrigin(); } catch { return unavailable; }
  const { data, error } = await client.auth.signUp({
    email, password, options: { emailRedirectTo: new URL("/account/confirm", origin).href },
  });
  // A misconfigured provider must not leave an unverified registration signed in.
  if (data.session) await client.auth.signOut({ scope: "local" });
  if (error?.status === 429) return { error: "Too many attempts. Please wait and try again." };
  return { notice: "If this address can register, check your email for a confirmation link. Course access requires a separate enrolment." };
}

export async function forgotPassword(_state: FormResult, form: FormData): Promise<FormResult> {
  const client = await publicAuth();
  if (!client) return unavailable;
  const email = validEmail(form.get("email"));
  if (!email) return { error: "Enter a valid email address." };
  let origin: string;
  try { origin = accountOrigin(); } catch { return unavailable; }
  await client.auth.resetPasswordForEmail(email, { redirectTo: new URL("/account/reset-password", origin).href });
  return { notice: "If an account exists, you’ll receive a password reset link by email." };
}

export async function confirmEmail(_state: FormResult, form: FormData): Promise<FormResult> {
  const client = await publicAuth();
  if (!client) return unavailable;
  const token = form.get("token");
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{20,160}$/.test(token)) return invalidLink;
  const { error } = await client.auth.verifyOtp({ type: "email", token_hash: token });
  if (error) return invalidLink;
  await client.auth.signOut({ scope: "local" });
  redirect("/sign-in?verified=1");
}

export async function resetPassword(_state: FormResult, form: FormData): Promise<FormResult> {
  const client = await publicAuth();
  if (!client) return unavailable;
  const token = form.get("token");
  const password = form.get("password");
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{20,160}$/.test(token)) return invalidLink;
  if (!passwordValid(password)) return { error: "Use at least 12 characters, up to 72 bytes." };
  const { error } = await client.auth.verifyOtp({ type: "recovery", token_hash: token });
  if (error) return invalidLink;
  const { error: updateError } = await client.auth.updateUser({ password });
  await client.auth.signOut({ scope: updateError ? "local" : "global" });
  if (updateError) return { error: "The password was not changed. Request another link or contact the Academy." };
  redirect("/sign-in?reset=1");
}

export async function signOut() {
  const client = await publicAuth();
  if (client) {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) redirect("/account/sign-out-error");
  }
  redirect("/sign-in");
}

export async function acceptInvitation(_state: FormResult, form: FormData): Promise<FormResult> {
  const client = await publicAuth();
  if (!client) return unavailable;
  const token = form.get("token");
  if (!invitationToken(token)) return invalidLink;
  const digest = createHash("sha256").update(token).digest("hex");
  const service = serviceClient();
  const { data: invitation } = await service.rpc("lms_invitation_state", { digest });
  const password = form.get("password");
  if (invitation === "set_password" && !passwordValid(password)) return { error: "Use at least 12 characters, up to 72 bytes." };
  if (invitation !== "set_password" && invitation !== "sign_in") return invalidLink;

  const user = await identity();
  if (user?.context.suspended) return invalidLink;
  if (user?.context.strong_required && !user.context.aal2) {
    redirect(`/account/mfa?next=${encodeURIComponent(`/onboarding?token=${token}`)}`);
  }
  if (invitation === "sign_in" && !user) redirect(`/sign-in?next=${encodeURIComponent(`/onboarding?token=${token}`)}`);

  const { data, error } = await service.rpc("lms_claim_invitation", {
    digest, ...(user ? { authenticated_user: user.id } : {}),
  }).maybeSingle();
  if (error || !data) return invalidLink;

  if (data.needs_password) {
    if (!passwordValid(password)) return invalidLink;
    const { data: proof, error: proofError } = await service.auth.admin.generateLink({ type: "magiclink", email: data.registered_email });
    if (proofError || proof.user.id !== data.learner) return invalidLink;
    const { data: verified, error: verificationError } = await client.auth.verifyOtp({
      type: "email", token_hash: proof.properties.hashed_token,
    });
    if (verificationError || verified.user?.id !== data.learner) {
      await client.auth.signOut({ scope: "local" });
      return invalidLink;
    }
    const { error: updateError } = await client.auth.updateUser({ password });
    if (updateError) {
      await client.auth.signOut({ scope: "local" });
      return { error: "Password setup could not finish. Request a fresh invitation or reset link." };
    }
  }

  redirect(`/student/courses?enrolment=${encodeURIComponent(data.enrolment)}`);
}

export async function updateProfile(_state: FormResult, form: FormData): Promise<FormResult> {
  if (previewMode()) return unavailable;
  const user = await requireIdentity();
  const name = form.get("display-name");
  const zone = form.get("time-zone");
  if (typeof name !== "string" || !name.trim() || name.trim().length > 120 || typeof zone !== "string" || zone.length > 100) {
    return { error: "Enter a name and a valid time zone." };
  }
  try { new Intl.DateTimeFormat("en-GB", { timeZone: zone }); } catch { return { error: "Choose a valid time zone." }; }
  const { data, error } = await user.client.from("profiles").update({ display_name: name.trim(), time_zone: zone })
    .eq("id", user.id).select("id").maybeSingle();
  if (error || !data) return { error: "Profile changes could not be saved." };
  revalidatePath("/settings");
  return { notice: "Profile saved." };
}

export async function enrolMfa(): Promise<FormResult> {
  if (previewMode()) return unavailable;
  const user = await identity();
  if (!user || user.context.suspended) return unavailable;
  const { data: factors, error: listError } = await user.client.auth.mfa.listFactors();
  if (listError || (!user.context.aal2 && factors.totp.some((factor) => factor.status === "verified"))) {
    return { error: "Verify your existing authenticator first." };
  }
  // Clear abandoned setup attempts before creating a new factor.
  for (const factor of factors.all) {
    if (factor.factor_type === "totp" && factor.status === "unverified") await user.client.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await user.client.auth.mfa.enroll({ factorType: "totp", friendlyName: "SavvySphere Academy" });
  if (error) return { error: "Authenticator setup could not start." };
  return { factorId: data.id, secret: data.totp.secret };
}

export async function verifyMfa(_state: FormResult, form: FormData): Promise<FormResult> {
  if (previewMode()) return unavailable;
  const user = await identity();
  const factorId = form.get("factor");
  const code = form.get("code");
  if (!user || user.context.suspended || !validUuid(factorId) || typeof code !== "string" || !/^\d{6}$/.test(code)) {
    return { error: "Enter the six-digit authenticator code." };
  }
  const { error } = await user.client.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { error: "The code could not be verified. Try the current code." };
  redirect(onboardingContinuation(form.get("next")) ?? dashboardFor(user.context.role_codes));
}

export async function removeMfa(_state: FormResult, form: FormData): Promise<FormResult> {
  if (previewMode()) return unavailable;
  const user = await requireIdentity();
  const factorId = form.get("factor");
  if (!user.context.aal2 || !validUuid(factorId) || user.context.role_codes.some((role) => role === "admin" || role === "super_admin")) {
    return { error: "This authenticator cannot be removed from this account." };
  }
  const { error } = await user.client.auth.mfa.unenroll({ factorId });
  if (error) return { error: "The authenticator could not be removed." };
  revalidatePath("/account/mfa");
  return { notice: "Authenticator removed." };
}
