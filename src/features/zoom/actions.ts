"use server";

import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/features/auth/identity";
import { serviceClient } from "@/features/auth/client";
import { hasRole, validUuid } from "@/features/auth/policy";
import { bunnyRequest, bunnySettings } from "@/features/video/bunny";
import { hash, processingState } from "@/features/video/policy";
import type { FormResult } from "@/features/auth/actions";

function refresh() {
  revalidatePath("/curriculum");
  revalidatePath("/instructor");
  revalidatePath("/student", "layout");
  revalidatePath("/learn/[lesson]", "page");
}

export async function manageZoom(_state: FormResult, form: FormData): Promise<FormResult> {
  const staff = await requireIdentity();
  const target = form.get("session");
  const operation = String(form.get("operation") ?? "");
  const supported = ["details","create","associate","sync","scan","cancel","recording_edit","publish","unpublish","retry"];
  if (!validUuid(target) || !supported.includes(operation)) return {error:"Choose a class and operation."};
  if (["create","associate","sync","scan"].includes(operation) && !process.env.ZOOM_ACCOUNT_ID) {
    return {error:"Zoom automation is awaiting Academy configuration. You can still use a manual attendee link."};
  }
  const fields = operation==="details" ? {
    description:String(form.get("description") ?? "").slice(0,4000),
    instructor:String(form.get("instructor") ?? ""),
    join_enabled:form.has("join_enabled"),
    ...(hasRole(staff.context.role_codes,"admin") ? {auto_publish:form.has("auto_publish")} : {}),
  } : {
    meeting:String(form.get("meeting") ?? ""),
    recording:String(form.get("recording") ?? ""),
    title:String(form.get("title") ?? "").trim().slice(0,150),
    lesson:String(form.get("lesson") ?? ""),
  };
  const { error } = await staff.client.rpc("lms_zoom_manage",{ target,operation,fields });
  if (error) return {error: error.code==="42501" ? "You cannot manage this class."
    : "The action could not be saved. Check the class, its current Zoom operation and recording status."};
  refresh();
  return {notice:["create","associate","sync","scan","cancel","retry"].includes(operation) ? "Saved. Any provider work is queued for the Zoom worker." : "Classroom changes saved."};
}

export async function manageManualRecording(target: string, form: FormData) {
  const user = await requireIdentity("admin");
  const settings = bunnySettings();
  if (!settings || !validUuid(target)) return {error:"Protected video hosting is unavailable."};
  const scope = await user.client.rpc("lms_zoom_workspace",{target}).maybeSingle();
  if (!scope.data || scope.error) return {error:"This class is unavailable."};
  const db = serviceClient();
  const operation = form.get("operation");
  let recording = form.get("asset");
  try {
    if (operation==="create") {
      const title=String(form.get("title") ?? "").trim();
      if (!title || title.length>150) return {error:"Enter a recording title of up to 150 characters."};
      const asset = await (await bunnyRequest(settings,"",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title})})).json();
      if (!validUuid(asset.guid)) return {error:"The video provider did not allocate a valid asset."};
      const registered = await db.rpc("lms_zoom_manual_registration",{actor:user.id,target,title,provider:settings.provider,guid:asset.guid});
      if (registered.error || !registered.data) {
        if (registered.error?.code?.startsWith("23")) await bunnyRequest(settings,`/${asset.guid}`,{method:"DELETE"}).catch(()=>undefined);
        return {error:"The upload could not be registered for this class."};
      }
      recording=registered.data;
    }
    if (!validUuid(recording)) return {error:"Select a pending upload."};
    const classroom = operation==="create" ? (await user.client.rpc("lms_zoom_workspace",{target}).maybeSingle()).data?.class_id : scope.data.class_id;
    if (!classroom) return {error:"Class unavailable."};
    const entry = await db.from("zoom_recordings").select("id,video_asset_id,zoom_recording_id,status").eq("id",recording)
      .eq("live_class_id",classroom).like("zoom_recording_id","manual:%").maybeSingle();
    if (!entry.data?.video_asset_id || !entry.data.zoom_recording_id.startsWith("manual:")) return {error:"Manual recording unavailable."};
    const guid = entry.data.zoom_recording_id.slice(7);
    if (!validUuid(guid)) return {error:"Invalid video reference."};
    if (operation==="create" || operation==="resume") {
      if (entry.data.status!=="pending") return {error:"This recording is no longer pending upload."};
      const expires=Math.floor(Date.now()/1000)+3600;
      return {asset:recording,upload:{
        LibraryId:settings.library,VideoId:guid,AuthorizationExpire:String(expires),
        AuthorizationSignature:hash(`${settings.library}${settings.api}${expires}${guid}`),
      }};
    }
    if (operation!=="status") return {error:"Unknown recording operation."};
    const info = await (await bunnyRequest(settings,`/${guid}`)).json();
    const status = processingState(info.status);
    const duration = Number.isSafeInteger(info.length) && info.length>0 ? Number(info.length) : null;
    const media = await db.from("video_assets").update({status,duration_seconds:duration}).eq("id",entry.data.video_asset_id)
      .eq("provider",settings.provider).select("id").maybeSingle();
    if (media.error || !media.data) return {error:"The video belongs to a different library or is unavailable."};
    const result = await db.from("zoom_recordings").update(status==="ready" ? {status} : {status,released_at:null}).eq("id",recording);
    if (result.error) return {error:"The recording status could not be saved."};
    refresh();
    return {notice:`Recording status: ${status}.`};
  } catch {
    return {error:"The video provider could not complete the action. Try again."};
  }
}
