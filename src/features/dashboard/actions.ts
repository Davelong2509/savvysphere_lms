"use server";

import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/features/auth/identity";
import { hasRole, validUuid } from "@/features/auth/policy";
import type { FormResult } from "@/features/auth/actions";
import { safeSupportUrl } from "./format";

export async function publishGrade(_state: FormResult, fields: FormData): Promise<FormResult> {
  const actor = await requireIdentity();
  if (!hasRole(actor.context.role_codes, "instructor") && !hasRole(actor.context.role_codes, "admin")) {
    return { error: "You do not have access to grading." };
  }
  const target = fields.get("submission");
  const score = fields.get("score");
  const feedback = fields.get("feedback");
  if (!validUuid(target) || typeof score !== "string" || !/^\d{1,3}(\.\d{1,2})?$/.test(score)
    || Number(score) > 100 || typeof feedback !== "string" || feedback.length > 6000) {
    return { error: "Enter a score from 0 to 100 and feedback of up to 6,000 characters." };
  }
  const { error } = await actor.client.rpc("lms_dashboard_grade", { target, score: Number(score), commentary: feedback.trim() });
  if (error) return { error: "The grade could not be published. Check that the submission is in your assigned cohort." };
  revalidatePath("/instructor");
  revalidatePath("/student");
  return { notice: "Grade and feedback published." };
}

export async function manageCertificate(_state: FormResult, fields: FormData): Promise<FormResult> {
  const actor = await requireIdentity("admin");
  const target = fields.get("target");
  const operation = fields.get("operation");
  if (!validUuid(target) || (operation !== "issue" && operation !== "revoke" && operation !== "reissue")) return { error: "Choose a valid record." };
  const { error } = await actor.client.rpc("lms_dashboard_certificate", { target, operation });
  if (error) return { error: operation !== "revoke"
    ? "Check that certificates are enabled and this learner meets the programme requirements."
    : "This certificate could not be revoked. It may already have been revoked." };
  revalidatePath("/admin");
  revalidatePath("/student");
  return { notice: operation === "issue" ? "Certificate issued." : operation === "reissue" ? "Certificate replaced with a new reference." : "Certificate revoked." };
}

export async function updateSupport(_state: FormResult, fields: FormData): Promise<FormResult> {
  const actor = await requireIdentity("admin");
  const value = fields.get("url");
  const url = typeof value === "string" && value.length <= 400 ? safeSupportUrl(value.trim()) : undefined;
  if (!url) return { error: "Enter a valid HTTPS address." };
  const { error } = await actor.client.rpc("lms_dashboard_support", { url });
  if (error) return { error: "The support address could not be updated." };
  revalidatePath("/admin");
  revalidatePath("/student");
  return { notice: "Student support address updated." };
}
