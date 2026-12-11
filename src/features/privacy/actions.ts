"use server";

import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/features/auth/identity";
import { validUuid } from "@/features/auth/policy";
import type { FormResult } from "@/features/auth/actions";

export async function updatePrivacyRequest(_state: FormResult, form: FormData): Promise<FormResult> {
  const user = await requireIdentity();
  const operation = form.get("operation");
  const target = form.get("target");
  const kind = form.get("kind");
  if (operation === "request" ? (kind !== "access" && kind !== "erasure") :
    (typeof operation !== "string" || !["withdraw","reviewing","resolved","declined"].includes(operation) || !validUuid(target))) {
    return { error: "Select a valid privacy action." };
  }
  const { error } = await user.client.rpc("lms_manage_privacy_request", {
    operation: String(operation),
    ...(operation === "request" ? { request_kind: String(kind) } : { target: String(target) }),
  });
  if (error) return {error:"The privacy request could not be changed."};
  revalidatePath("/settings/privacy");
  revalidatePath("/admin/privacy");
  return {notice:operation === "request" ? "Your request is recorded for the Academy to review." : "Request updated."};
}
