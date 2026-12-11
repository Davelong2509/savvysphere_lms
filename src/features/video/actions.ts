"use server";

import { serviceClient } from "@/features/auth/client";
import { requireIdentity } from "@/features/auth/identity";
import { validUuid } from "@/features/auth/policy";
import { visibleLesson } from "@/features/learning/access";
import { bunnyRequest, bunnySettings, lessonVideos } from "./bunny";
import { hash, processingState, signedPlayback } from "./policy";

export async function videoPlayback(lesson: string, enrolment?: string) {
  const settings = bunnySettings();
  if (!settings || !validUuid(lesson)) return null;
  const user = await requireIdentity();
  const visible = await visibleLesson(user.client, lesson);
  if (!visible) return null;
  if (enrolment) {
    if (!validUuid(enrolment)) return null;
    const path = await user.client.rpc("lms_learning_path", { current_enrolment: enrolment });
    if (!path.data?.some(item => item.lesson_id === lesson && item.available)) return null;
  } else {
    const scope = await user.client.rpc("lms_curriculum_scope", { area: "lesson", target: lesson });
    if (!scope.data) return null;
  }
  const videos = await lessonVideos(lesson, settings.provider);
  const video = videos.find(item => item.video_assets.status === "ready")?.video_assets;
  if (!video) return null;
  const url = signedPlayback(settings.library, video.provider_asset_id, settings.key);
  return url ? { url, duration: video.duration_seconds } : null;
}

export async function manageVideo(lesson: string, form: FormData) {
  const settings = bunnySettings();
  if (!settings || !validUuid(lesson)) return { error: "Video hosting is unavailable." };
  const user = await requireIdentity();
  const scope = await user.client.rpc("lms_curriculum_scope", { area: "lesson", target: lesson });
  if (!scope.data) return { error: "You cannot manage video for this lesson." };
  const db = serviceClient();
  const operation = form.get("operation");
  const json = (body: object): RequestInit => ({
    method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" },
  });
  try {
    const videos = await lessonVideos(lesson, settings.provider);
    let asset = videos.find(item => item.video_assets.id === form.get("asset"))?.video_assets;
    const title = String(form.get("title") ?? "").trim();
    if (operation === "create") {
      if (!title || title.length > 120) return { error: "Enter a title of up to 120 characters." };
      const last = await db.from("lesson_videos").select("position").eq("lesson_id", lesson).order("position", { ascending: false }).limit(1).maybeSingle();
      if (last.error) throw last.error;
      const { guid } = await (await bunnyRequest(settings, "", json({ title }))).json();
      if (!validUuid(guid)) throw new Error("Invalid provider video ID");
      const insert = await db.from("video_assets").insert({ provider: settings.provider, provider_asset_id: guid }).select("id,provider_asset_id,status,duration_seconds").single();
      if (insert.error) {
        await bunnyRequest(settings, `/${guid}`, { method: "DELETE" });
        throw insert.error;
      }
      asset = insert.data;
      const link = await db.from("lesson_videos").insert({ lesson_id: lesson, video_asset_id: asset.id, position: (last.data?.position ?? 0) + 1 });
      if (link.error) {
        await db.from("video_assets").delete().eq("id", asset.id);
        await bunnyRequest(settings, `/${guid}`, { method: "DELETE" });
        throw link.error;
      }
    }
    if (!asset || !validUuid(asset.provider_asset_id)) return { error: "Video unavailable." };
    const video = asset.provider_asset_id;
    const path = `/${video}`;
    if (operation === "create" || operation === "resume") {
      if (asset.status !== "pending") return { error: "Create a replacement for this video." };
      const expires = Math.floor(Date.now() / 1000) + 3600;
      return { asset: asset.id, upload: {
        LibraryId: settings.library, VideoId: video, AuthorizationExpire: String(expires),
        AuthorizationSignature: hash(`${settings.library}${settings.api}${expires}${video}`),
      } };
    }
    if (operation === "archive") {
      const { error } = await db.from("lesson_videos").delete().eq("lesson_id", lesson).eq("video_asset_id", asset.id);
      if (error) throw error;
      return { notice: "Video detached from this lesson." };
    }
    if (operation === "title") {
      if (!title || title.length > 120) return { error: "Enter a title of up to 120 characters." };
      await bunnyRequest(settings, path, json({ title }));
    } else if (operation === "caption") {
      const file = form.get("caption");
      const language = String(form.get("language") ?? "").toLowerCase();
      const label = String(form.get("label") ?? "").trim();
      if (!(file instanceof File) || file.size < 1 || file.size > 256000 || !/^[a-z]{2,3}$/.test(language) || !label || label.length > 80) {
        return { error: "Use a small WebVTT caption file, a language code and a label." };
      }
      const contents = await file.text();
      if (!contents.trimStart().startsWith("WEBVTT")) return { error: "Provide a WebVTT file." };
      await bunnyRequest(settings, `${path}/captions/${language}`, json({ srclang: language, label, captionsFile: Buffer.from(contents).toString("base64") }));
    } else if (operation === "thumbnail") {
      const file = form.get("thumbnail");
      if (!(file instanceof File) || !["image/jpeg", "image/png"].includes(file.type) || file.size < 1 || file.size > 512000) {
        return { error: "Choose a JPEG or PNG thumbnail under 500 KB." };
      }
      await bunnyRequest(settings, `${path}/thumbnail`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: await file.arrayBuffer() });
    } else if (operation !== "status") {
      return { error: "Unknown video operation." };
    }
    const info = await (await bunnyRequest(settings, path)).json();
    const status = processingState(info.status);
    const duration = Number.isSafeInteger(info.length) && info.length > 0 ? info.length : null;
    const update = await db.from("video_assets").update({ status, duration_seconds: duration }).eq("id", asset.id);
    if (update.error) throw update.error;
    return { notice: `${typeof info.title === "string" ? info.title : "Video"}: ${status}${duration ? ` · ${duration} seconds` : ""}` };
  } catch {
    return { error: "The video operation failed. Check provider configuration or retry." };
  }
}

export async function recordVideoPosition(lesson: string, enrolment: string, seconds: number, completed: boolean) {
  if (!validUuid(lesson) || !validUuid(enrolment) || !Number.isSafeInteger(seconds) || seconds < 0 || seconds > 86400) return;
  const user = await requireIdentity("student");
  await user.client.rpc("lms_save_lesson_progress", { target: lesson, current_enrolment: enrolment, seconds, completed: completed === true });
}
