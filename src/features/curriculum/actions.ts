"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { authConfig, previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";
import { serviceClient } from "@/features/auth/client";
import { hasRole, validUuid } from "@/features/auth/policy";
import type { FormResult } from "@/features/auth/actions";
import type { Json } from "@/lib/database.types";
import { fileExtension, filePolicies, resourceUploadFormat, type UploadKind } from "./files";
import { submissionFormat, submissionLimit } from "./submission-file";
import { scanSubmission } from "./scan";
import { priceInMinorUnits } from "./pricing";

const operations = new Set(["programme","course","programme_instructor","course_instructor","cohort_instructor","offering","price","module",
  "lesson","cohort","schedule","announcement","release","unlock","deadline","assessment","question","assignment",
  "cover","media","resource","reorder","prerequisite"]);
const fields = ["id", "parent", "related", "status", "title", "slug", "summary", "body", "mode", "manual", "access_days",
  "currency", "amount_minor", "kind", "duration_minutes", "starts_at", "ends_at", "due_at", "time_zone", "join_url", "rule",
  "offset_days", "pass_percent", "max_attempts", "answer", "points", "object_key", "area", "remove", "question_kind", "due_at", "time_limit_minutes", "rubric", "allow_zip", "resource_scope", "category", "assignment_id"] as const;

async function staffIdentity() {
  if (previewMode()) return null;
  const user = await requireIdentity();
  return hasRole(user.context.role_codes, "admin") || hasRole(user.context.role_codes, "instructor") ? user : null;
}

function refreshCurriculum() {
  revalidatePath("/curriculum");
  revalidatePath("/student", "layout");
  revalidatePath("/learn/[lesson]", "page");
}

export async function saveCurriculum(_state: FormResult, form: FormData): Promise<FormResult> {
  const staff = await staffIdentity();
  const operation = form.get("operation");
  if (!staff || typeof operation !== "string" || !operations.has(operation)) return { error: "This action is unavailable." };
  const values: Record<string, Json> = {};
  for (const key of fields) {
    const raw = form.get(key);
    if (typeof raw !== "string") continue;
    if (raw.length > (key === "body" ? 100000 : key === "summary" || key === "rubric" ? 4000 : 500)) return { error: "One of the fields is too long." };
    if (["starts_at", "ends_at", "due_at"].includes(key) && raw) {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) || !Number.isFinite(Date.parse(`${raw}Z`))) {
        return { error: "Enter a valid UTC date and time." };
      }
      values[key] = `${raw}Z`;
    } else values[key] = raw;
  }
  if (operation === "price") {
    const amount = priceInMinorUnits(form.get("display_amount"), form.get("currency"));
    if (amount === null) return { error: "Enter a valid amount with the decimal places allowed for this currency." };
    values.amount_minor = amount;
    values.currency = String(form.get("currency")).trim().toUpperCase();
  }
  if (operation === "question" && values.remove !== "true") {
    const choices = form.get("choices");
    if (typeof choices !== "string" || choices.length > 6000) return { error: "Enter one option per line." };
    values.choices = choices.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  }
  if (operation === "reorder") {
    try {
      const list: unknown = JSON.parse(String(form.get("order")));
      if (!Array.isArray(list) || list.length > 1000 || !list.every(validUuid)) throw new Error("Invalid order");
      values.order = list;
    } catch {
      return { error: "The order is invalid. Reload the editor and try again." };
    }
  }
  const { error } = await staff.client.rpc("lms_curriculum_write", { operation, fields: values });
  if (error) {
    const details = error.code === "23505" ? "Check whether the slug or item already exists." :
      error.code === "42501" ? "You do not have permission to edit this item." :
        "Check the selected records, required fields and prerequisite or release settings.";
    return { error: `The change could not be saved. ${details}` };
  }
  refreshCurriculum();
  return { notice: operation === "reorder" ? "Order saved." : "Changes saved." };
}

export async function prepareCurriculumUpload(kind: UploadKind, parent: string, mime: string, size: number, filename: string) {
  const staff = await staffIdentity();
  if (!staff || !Object.hasOwn(filePolicies, kind) || !validUuid(parent) || !process.env.SUPABASE_SECRET_KEY) {
    return { error: "Uploads are unavailable." } as const;
  }
  const resource = kind === "resource" ? resourceUploadFormat(filename, size) : null;
  const extension = kind === "resource" ? resource?.extension : fileExtension(kind, mime, size);
  if (!extension) return { error: "This file type or size is not supported." } as const;
  const policy = filePolicies[kind];
  const { data: allowed } = await staff.client.rpc("lms_curriculum_scope", { area: policy.scope, target: parent });
  if (!allowed) return { error: "You cannot attach files to this item." } as const;
  const path = `${parent}/${randomUUID()}.${extension}`;
  const { data, error } = await serviceClient().storage.from(policy.bucket).createSignedUploadUrl(path);
  const config = authConfig();
  if (error || !data || !config) return { error: "The upload could not start." } as const;
  return { bucket: policy.bucket, path, token: data.token, url: config.url, key: config.key, mime: resource?.mime ?? mime } as const;
}

export async function saveProgress(_state: FormResult, form: FormData): Promise<FormResult> {
  if (previewMode()) return { error: "Progress requires a live account." };
  const user = await requireIdentity("student");
  const enrolment = form.get("enrolment");
  const lesson = form.get("lesson");
  const position = form.get("seconds");
  const seconds = typeof position === "string" && /^\d{1,5}$/.test(position) ? Number(position) : undefined;
  if (!validUuid(enrolment) || !validUuid(lesson)) return { error: "Choose an available lesson." };
  const completed = form.get("completed") === "true";
  const { error } = await user.client.rpc("lms_save_lesson_progress", {
    current_enrolment: enrolment, target: lesson, ...(seconds !== undefined ? { seconds } : {}), completed,
  });
  if (error) return { error: "Progress could not be saved for this enrolment." };
  revalidatePath(`/learn/${lesson}`);
  revalidatePath("/student/courses");
  revalidatePath("/student");
  return { notice: completed ? "Lesson completed." : "Learning position saved." };
}

export async function submitWork(_state: FormResult, form: FormData): Promise<FormResult> {
  if (previewMode()) return { error: "Submission requires a live account." };
  const user = await requireIdentity("student");
  const enrolment = form.get("enrolment");
  const id = form.get("work");
  const lesson = form.get("lesson");
  const kind = form.get("kind");
  if (!validUuid(enrolment) || !validUuid(id) || !validUuid(lesson) || (kind !== "quiz" && kind !== "assignment")) {
    return { error: "Select an available assessment or assignment." };
  }
  let response: Json = kind === "quiz"
    ? Object.fromEntries([...new Set(form.keys())].flatMap<[string, Json]>((key) => {
      const attempt = form.get("attempt");
      if (key === "attempt" && validUuid(attempt)) return [["_attempt", attempt]];
      if (key.startsWith("answer-") && validUuid(key.slice(7))) {
        return [[key.slice(7), form.getAll(key).filter(validUuid)]];
      }
      const value = form.get(key);
      if (key.startsWith("written-") && validUuid(key.slice(8)) && typeof value === "string") {
        return [[key.slice(8), value]];
      }
      return [];
    }))
    : String(form.get("response") ?? "");
  let uploaded: { key: string; clean: boolean } | undefined;
  const file = form.get("attachment");
  if (kind === "assignment" && file instanceof File && file.size) {
    if (file.size > submissionLimit || !process.env.SUPABASE_SECRET_KEY) return { error: "Attachment uploads require a file of up to 3 MB and configured storage." };
    const [assignment, path] = await Promise.all([
      user.client.from("assignments").select("allow_zip,lesson_id,status").eq("id", id).maybeSingle(),
      user.client.rpc("lms_learning_path", { current_enrolment: enrolment }),
    ]);
    if (!assignment.data || assignment.data.lesson_id !== lesson || assignment.data.status !== "published"
      || !path.data?.some((entry) => entry.lesson_id === lesson && entry.available)) return { error: "This assignment is unavailable." };
    const content = Buffer.from(await file.arrayBuffer());
    const format = submissionFormat(file.name, content, assignment.data.allow_zip);
    if (!format) return { error: "Choose an approved file type that matches the file contents." };
    const verdict = await scanSubmission(content, format.mime);
    if (verdict === "infected") return { error: "The attachment failed its safety check." };
    const key = `${user.id}/${randomUUID()}.${format.extension}`;
    const upload = await serviceClient().storage.from("lms-assignment-submissions").upload(key, content, { contentType: format.mime });
    if (upload.error) return { error: "The attachment could not be uploaded." };
    uploaded = { key, clean: verdict === "clean" };
    response = { notes: response, file_key: key, file_name: file.name };
  }
  const { data: submission, error } = await user.client.rpc("lms_submit_learning_work", {
    work_kind: kind, current_enrolment: enrolment, target: id, response,
  });
  if (error && uploaded && /^(22|23|42501)/.test(error.code)) {
    await serviceClient().storage.from("lms-assignment-submissions").remove([uploaded.key]);
  }
  if (error?.message === "Assignment deadline has passed") return { error: "The assignment deadline has passed." };
  if (error) return { error: "Submission was rejected. Check answers, access and attempt limits." };
  let pending = uploaded && !uploaded.clean;
  if (uploaded?.clean && submission) {
    const clearance = await serviceClient().from("submission_files").update({ cleared_for_download: true })
      .eq("submission_id", submission).eq("object_key", uploaded.key);
    pending = !!clearance.error;
  }
  revalidatePath(`/learn/${lesson}`);
  revalidatePath("/student");
  return { notice: pending ? "Submission received. The attachment is quarantined until it passes screening." : "Submission received." };
}


export async function startAssessment(_state: FormResult, form: FormData): Promise<FormResult> {
  if (previewMode()) return { error: "Assessment requires a live account." };
  const user = await requireIdentity("student");
  const [enrolment, target, lesson] = ["enrolment", "work", "lesson"].map((key) => form.get(key));
  if (!validUuid(enrolment) || !validUuid(target) || !validUuid(lesson)) return { error: "Assessment unavailable." };
  const { error } = await user.client.rpc("lms_start_assessment", { current_enrolment: enrolment, target });
  if (error) return { error: "The assessment could not start. Check access, the deadline and remaining attempts." };
  revalidatePath(`/learn/${lesson}`);
  return { notice: "Attempt started." };
}

export async function reviewLearningWork(_state: FormResult, form: FormData): Promise<FormResult> {
  const staff = await staffIdentity();
  const target = form.get("target");
  const operation = form.get("operation");
  const deadline = form.get("deadline");
  if (!staff || !validUuid(target) || (operation !== "grade_quiz" && operation !== "resubmit")) return { error: "Review unavailable." };
  if (operation === "resubmit" && (typeof deadline !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(deadline))) {
    return { error: "Enter the new deadline in UTC." };
  }
  const points = Object.fromEntries([...form.entries()].flatMap(([key, value]) => validUuid(key) && typeof value === "string" ? [[key, value]] : []));
  const { error } = await staff.client.rpc("lms_review_phase_eight", {
    operation, target, payload: { points, deadline: deadline ? `${deadline}Z` : null, feedback: String(form.get("feedback") ?? "") },
  });
  if (error) return { error: "Review rejected. Check access and the marks or deadline." };
  revalidatePath("/instructor", "layout");
  revalidatePath("/admin", "layout");
  revalidatePath("/student", "layout");
  revalidatePath("/learn/[lesson]", "page");
  return { notice: operation === "grade_quiz" ? "Assessment grade published." : "Resubmission requested." };
}

export async function rescanAssignmentFile(_state: FormResult, form: FormData): Promise<FormResult> {
  const staff = await staffIdentity();
  const target = form.get("target");
  if (!staff || !validUuid(target)) return { error: "Attachment review unavailable." };
  if (!process.env.SUBMISSION_SCAN_URL || !process.env.SUBMISSION_SCAN_TOKEN || !process.env.SUPABASE_SECRET_KEY) {
    return { error: "Screening is awaiting Academy configuration." };
  }
  const { data: key, error } = await staff.client.rpc("lms_quarantined_attachment", { target });
  if (error || !key) return { error: "The attachment is unavailable for review." };
  const service = serviceClient();
  const { data: file } = await service.storage.from("lms-assignment-submissions").download(key);
  if (!file || file.size > submissionLimit) return { error: "The attachment could not be screened." };
  const verdict = await scanSubmission(Buffer.from(await file.arrayBuffer()), file.type || "application/octet-stream");
  if (verdict !== "clean") return { error: verdict === "infected"
    ? "The attachment failed screening and remains quarantined." : "Screening could not complete. The attachment remains quarantined." };
  const { data: allowed } = await staff.client.rpc("lms_quarantined_attachment", { target });
  if (allowed !== key) return { error: "The attachment is no longer available for review." };
  const updated = await service.from("submission_files").update({ cleared_for_download: true }).eq("id", target).eq("object_key", key);
  if (updated.error) return { error: "The screening result could not be saved." };
  revalidatePath("/instructor", "layout");
  revalidatePath("/admin", "layout");
  revalidatePath("/learn/[lesson]", "page");
  return { notice: "The attachment passed screening and is ready to download." };
}
