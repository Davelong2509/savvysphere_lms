"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { serviceClient } from "./client";
import { accountOrigin, previewMode } from "./config";
import { requireIdentity } from "./identity";
import { sendOnboardingEmail } from "./mail";
import { validEmail, validUuid } from "./policy";
import type { FormResult } from "./actions";

type Service = ReturnType<typeof serviceClient>;

async function dispatchInvitation(service: Service, actor: string, enrolment: string): Promise<FormResult> {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    return { error: "Invitation email is not configured. Configure delivery, then use Resend invitation." };
  }
  const token = randomBytes(32).toString("base64url");
  const digest = createHash("sha256").update(token).digest("hex");
  const { data: invitation, error } = await service.rpc("lms_issue_invitation", { actor, enrolment, digest }).maybeSingle();
  if (error || !invitation) return { error: "Invitation could not be issued. Check eligibility and wait one minute between sends." };
  const id = invitation.invitation_id;
  const log = { idempotency_key: `academy-invitation-${id}`, template: "enrolment_invitation", attempt_count: 1 };
  let receipt: string;
  try {
    receipt = await sendOnboardingEmail(invitation.registered_email, token, id);
  } catch {
    await service.from("email_delivery_logs").insert({ ...log, status: "failed", last_error_code: "delivery_failed" });
    return { error: "Invitation delivery was not confirmed. Retry from the enrolment list." };
  }
  await service.from("email_delivery_logs").insert({ ...log, status: "sent", provider_message_id: receipt });
  return { notice: "The email provider accepted the invitation. The link expires after 24 hours." };
}

export async function inviteOrAssign(_state: FormResult, form: FormData): Promise<FormResult> {
  if (previewMode()) return { error: "Account changes require live mode." };
  const admin = await requireIdentity("admin");
  const email = validEmail(form.get("email"));
  const offering = form.get("offering");
  const cohort = form.get("cohort");
  const operation = form.get("intent");
  if (!email || !validUuid(offering) || (cohort && !validUuid(cohort)) || !["assign", "invite"].includes(String(operation))) {
    return { error: "Provide a learner email and select a valid offering and cohort." };
  }
  const service = serviceClient();
  const lookup = () => service.rpc("lms_lookup_account", { actor: admin.id, lookup_email: email }).maybeSingle();
  const { data, error } = await lookup();
  if (error) return { error: "Account lookup failed." };
  let target = data?.user_id;
  if (!target) {
    const created = await service.auth.admin.createUser({ email, email_confirm: false });
    if (created.error) {
      // Concurrent signup or staff provisioning can win the race. Reuse its account.
      const existing = await lookup();
      target = existing.data?.user_id;
    } else {
      target = created.data.user.id;
    }
  }
  if (!target) return { error: "The account could not be prepared." };
  const { data: enrolment, error: assignmentError } = await service.rpc("lms_approve_enrolment", {
    actor: admin.id, target, offering, ...(validUuid(cohort) ? { cohort } : {}),
  });
  if (assignmentError || !enrolment) return { error: "Assignment failed. Check offering eligibility or use the existing enrolment." };
  revalidatePath("/admin");
  if (operation === "assign") return { notice: "The sponsored enrolment was assigned without sending an invitation." };
  const result = await dispatchInvitation(service, admin.id, enrolment);
  return result.error ? { error: `Enrolment assigned. ${result.error}` } : result;
}

export async function approveOrResend(_state: FormResult, form: FormData): Promise<FormResult> {
  if (previewMode()) return { error: "Account changes require live mode." };
  const admin = await requireIdentity("admin");
  const id = form.get("enrolment");
  const operation = form.get("intent");
  if (!validUuid(id) || !["approve", "resend", "approve_manual", "issue_manual"].includes(String(operation))) return { error: "Select an enrolment." };
  const service = serviceClient();
  const { data: enrolment } = await admin.client.from("enrolments").select("id,student_id,offering_id,cohort_id,order_id")
    .eq("id", id).maybeSingle();
  if (!enrolment) return { error: "The enrolment could not be found." };
  const approving = operation === "approve" || operation === "approve_manual";
  if (approving) {
    const { error } = await service.rpc("lms_approve_enrolment", {
      actor: admin.id, target: enrolment.student_id, offering: enrolment.offering_id, existing: enrolment.id,
      ...(enrolment.cohort_id ? { cohort: enrolment.cohort_id } : {}),
    });
    if (error) return { error: "Approval failed. Check the pending enrolment, programme and payment status." };
  }
  revalidatePath("/admin");
  revalidatePath("/admin/payments");
  if (operation === "approve_manual") {
    return { notice: "Enrolment approved. Open the order to generate a secure link for your email." };
  }
  if (operation === "issue_manual") {
    let url: URL;
    try { url = new URL("/onboarding", accountOrigin()); }
    catch { return { error: "The Academy link origin is not configured." }; }
    const token = randomBytes(32).toString("base64url");
    const digest = createHash("sha256").update(token).digest("hex");
    const result = await service.rpc("lms_issue_invitation", { actor: admin.id, enrolment: id, digest }).maybeSingle();
    if (result.error || !result.data) {
      return { error: "A link could not be generated. Check enrolment eligibility and wait one minute between requests." };
    }
    url.searchParams.set("token", token);
    return { notice: "Link ready. Send it only to the registered learner. It expires after 24 hours.",
      onboardingLink: url.toString(), onboardingRecipient: result.data.registered_email };
  }
  if (enrolment.order_id) {
    const sandbox = await service.from("checkout_orders").select("order_id").eq("order_id", enrolment.order_id).maybeSingle();
    if (sandbox.error) return { error: "The enrolment email mode could not be verified." };
    if (sandbox.data && process.env.PAYMENT_TEST_EMAILS !== "true") {
      return { notice: operation === "approve" ? "Enrolment approved. Sandbox email delivery is disabled." : "Sandbox email delivery is disabled." };
    }
  }
  const result = await dispatchInvitation(service, admin.id, id);
  return operation === "approve" && result.error ? { error: `Enrolment approved. ${result.error}` } : result;
}

export async function manageAccount(_state: FormResult, form: FormData): Promise<FormResult> {
  if (previewMode()) return { error: "Account changes require live mode." };
  const admin = await requireIdentity("admin");
  const selected = form.get("target");
  const rawEmail = form.get("email");
  const email = validEmail(rawEmail);
  const operation = form.get("operation");
  const cohort = form.get("cohort");
  const allowed = ["suspend", "restore", "add_instructor", "remove_instructor", "assign_cohort", "remove_cohort"];
  if ((!validUuid(selected) && !email) || (rawEmail && !email) || (email && validUuid(selected))
    || typeof operation !== "string" || !allowed.includes(operation)) {
    return { error: "Choose one account or enter its registered email, then select an operation." };
  }
  if (["assign_cohort", "remove_cohort"].includes(operation) && !validUuid(cohort)) return { error: "Select a cohort." };
  const service = serviceClient();
  const lookup = email ? await service.rpc("lms_lookup_account", { actor: admin.id, lookup_email: email }).maybeSingle() : null;
  const target = lookup ? lookup.data?.user_id : selected;
  if (!validUuid(target)) return { error: "The account could not be found." };
  const { error } = await service.rpc("lms_manage_account", {
    actor: admin.id, target, operation, ...(validUuid(cohort) ? { cohort } : {}),
  });
  if (error) return { error: "Account change was denied or the selection is invalid." };
  revalidatePath("/admin");
  return { notice: "Account updated." };
}
