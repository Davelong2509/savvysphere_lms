"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { authConfig, previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";
import { serviceClient } from "@/features/auth/client";
import { hasRole, validUuid } from "@/features/auth/policy";
import type { FormResult } from "@/features/auth/actions";
import type { Json } from "@/lib/database.types";
import { fileExtension, filePolicies, type UploadKind } from "./files";
import { priceInMinorUnits } from "./pricing";

const operations = new Set(["programme","course","programme_instructor","course_instructor","cohort_instructor","offering","price","module",
  "lesson","cohort","schedule","announcement","release","unlock","deadline","assessment","question","assignment",
  "cover","media","resource","reorder","prerequisite"]);
const fields = ["id", "parent", "related", "status", "title", "slug", "summary", "body", "mode", "manual", "access_days",
  "currency", "amount_minor", "kind", "duration_minutes", "starts_at", "ends_at", "time_zone", "join_url", "rule",
  "offset_days", "pass_percent", "max_attempts", "answer", "points", "object_key", "area", "remove"] as const;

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
    if (raw.length > (key === "body" ? 100000 : key === "summary" ? 4000 : 500)) return { error: "One of the fields is too long." };
    if (["starts_at", "ends_at"].includes(key) && raw) {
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

export async function prepareCurriculumUpload(kind: UploadKind, parent: string, mime: string, size: number) {
  const staff = await staffIdentity();
  if (!staff || !Object.hasOwn(filePolicies, kind) || !validUuid(parent) || !process.env.SUPABASE_SECRET_KEY) {
    return { error: "Uploads are unavailable." } as const;
  }
  const extension = fileExtension(kind, mime, size);
  if (!extension) return { error: "This file type or size is not supported." } as const;
  const policy = filePolicies[kind];
  const { data: allowed } = await staff.client.rpc("lms_curriculum_scope", { area: policy.scope, target: parent });
  if (!allowed) return { error: "You cannot attach files to this item." } as const;
  const path = `${parent}/${randomUUID()}.${extension}`;
  const { data, error } = await serviceClient().storage.from(policy.bucket).createSignedUploadUrl(path);
  const config = authConfig();
  if (error || !data || !config) return { error: "The upload could not start." } as const;
  return { bucket: policy.bucket, path, token: data.token, url: config.url, key: config.key } as const;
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
  const response = kind === "quiz"
    ? Object.fromEntries([...form.entries()].flatMap(([key, value]) =>
      key.startsWith("answer-") && validUuid(key.slice(7)) && validUuid(value) ? [[key.slice(7), value]] : []))
    : String(form.get("response") ?? "");
  const { error } = await user.client.rpc("lms_submit_learning_work", {
    work_kind: kind, current_enrolment: enrolment, target: id, response,
  });
  if (error?.message === "Assignment deadline has passed") return { error: "The assignment deadline has passed." };
  if (error) return { error: "Submission was rejected. Check answers, access and attempt limits." };
  revalidatePath(`/learn/${lesson}`);
  return { notice: "Submission received." };
}
