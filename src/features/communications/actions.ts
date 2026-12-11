"use server";

import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/features/auth/identity";
import { validUuid } from "@/features/auth/policy";
import { signaturePng } from "@/features/certificates/signature";
import type { FormResult } from "@/features/auth/actions";

export async function acknowledgeNotice(_state: FormResult, form: FormData): Promise<FormResult> {
  const { client, id } = await requireIdentity();
  const target = form.get("target");
  if (target !== "all" && !validUuid(target)) return { error: "Choose a notification." };
  const mutation = client.from("notifications").update({ read_at: new Date().toISOString() }).eq("recipient_id", id).is("read_at", null);
  const { error } = await (target === "all" ? mutation : mutation.eq("id", target));
  if (error) return { error: "Notifications could not be updated." };
  revalidatePath("/", "layout");
  return { notice: "Marked as read." };
}

export async function updatePreferences(_state: FormResult, form: FormData): Promise<FormResult> {
  const { client, id } = await requireIdentity();
  const { error } = await client.from("notification_preferences").upsert({
    user_id: id, reminders: form.has("reminders"), announcements: form.has("announcements"), learning_email: form.has("learning_email"),
  });
  if (error) return { error: "Preferences could not be saved." };
  revalidatePath("/notifications");
  return { notice: "Preferences saved." };
}

export async function publishProgrammeAnnouncement(_state: FormResult, form: FormData): Promise<FormResult> {
  const { client } = await requireIdentity("admin");
  const programme = form.get("programme");
  const headline = String(form.get("headline") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  if (!validUuid(programme) || !headline || headline.length > 200 || !body || body.length > 10000) {
    return { error: "Select a programme and enter a title and announcement." };
  }
  const { error } = await client.rpc("lms_publish_programme_announcement", { programme, headline, body });
  if (error) return { error: "The announcement could not be published." };
  revalidatePath("/notifications");
  return { notice: "Programme announcement published." };
}

export async function saveCommunicationSetting(_state: FormResult, form: FormData): Promise<FormResult> {
  const { client } = await requireIdentity("admin");
  const setting = form.get("setting");
  const programme = form.get("programme");
  if ((setting !== "certificate" && setting !== "whatsapp") || (programme && !validUuid(programme))) {
    return { error: "Choose a valid setting." };
  }
  const attachment = form.get("signature");
  let signature: string | undefined;
  if (setting === "certificate" && attachment instanceof File && attachment.size) {
    if (attachment.size>98_304 || attachment.type!=="image/png") return { error: "Use a PNG signature up to 96 KiB." };
    const bytes = Buffer.from(await attachment.arrayBuffer());
    if (!signaturePng(bytes)) return { error: "Use a valid PNG signature up to 1,000 × 400 pixels." };
    signature = bytes.toString("base64");
  }
  const value = setting === "certificate"
    ? { enabled: form.has("enabled"), minimum_assignment: String(form.get("minimum") ?? "").trim(),
      heading: String(form.get("heading") ?? "").trim(), signatory: String(form.get("signatory") ?? "").trim(),
      signatory_title: String(form.get("signatory_title") ?? "").trim(),
      ...(signature ? { signature_png: signature } : { clear_signature: form.has("clear_signature") }) }
    : programme ? { enquiry: String(form.get("enquiry") ?? "").trim() }
      : { number: String(form.get("number") ?? "").trim(), enquiry: String(form.get("enquiry") ?? "").trim(),
        payment: String(form.get("payment") ?? "").trim() };
  const { error } = await client.rpc("lms_set_communication_setting", {
    setting, value, ...(validUuid(programme) ? { programme } : {}),
  });
  if (error) return { error: "Settings could not be saved. Check the fields and your permissions." };
  revalidatePath("/admin", "layout");
  revalidatePath("/student");
  revalidatePath("/payment-confirmation");
  return { notice: "Settings saved." };
}

export async function requestApprovalEmail(_state: FormResult, form: FormData): Promise<FormResult> {
  const { client } = await requireIdentity("admin");
  const target = form.get("target");
  if (!validUuid(target)) return { error: "Select an enrolment." };
  const { error } = await client.rpc("lms_queue_approved_notice", { target });
  if (error) return { error: "The approval notice could not be queued for this enrolment." };
  return { notice: "Approval notice queued. Delivery is recorded in Communications." };
}
