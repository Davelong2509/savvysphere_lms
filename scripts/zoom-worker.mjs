import { normalisedAttendee, recordingFiles } from "../src/features/zoom/policy.ts";
import { createClient } from "@supabase/supabase-js";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { createWriteStream, createReadStream } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

const env = process.env;
const config = {
  supabase:env.NEXT_PUBLIC_SUPABASE_URL, secret:env.SUPABASE_SECRET_KEY,
  account:env.ZOOM_ACCOUNT_ID, client:env.ZOOM_CLIENT_ID, clientSecret:env.ZOOM_CLIENT_SECRET, host:env.ZOOM_HOST_USER_ID,
  library:env.BUNNY_STREAM_LIBRARY_ID, bunnyKey:env.BUNNY_STREAM_API_KEY,
  maxBytes:Number(env.ZOOM_MAX_RECORDING_BYTES ?? 3*1024**3),
};
if (!config.supabase || !config.secret || !config.account || !config.client || !config.clientSecret
  || !/^\d+$/.test(config.library ?? "") || !config.bunnyKey || env.BUNNY_STREAM_PROTECTED!=="true"
  || !Number.isSafeInteger(config.maxBytes) || config.maxBytes<1024) {
  process.stderr.write("Zoom worker configuration is incomplete.\n");
  process.exit(1);
}
const db = createClient(config.supabase,config.secret,{ auth:{persistSession:false,autoRefreshToken:false} });
const bunnyBase = `https://video.bunnycdn.com/library/${config.library}/videos`;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class ProviderError extends Error {
  constructor(code, retry = true) { super(code); this.retry = retry; }
}
async function rpc(name,args={}) {
  const result = await db.rpc(name,args);
  if (result.error) throw new ProviderError("database_error");
  return result.data;
}
let token;
let expires=0;
async function zoomToken() {
  if (token && Date.now()<expires) return token;
  const target = new URL("https://zoom.us/oauth/token");
  target.searchParams.set("grant_type","account_credentials");
  target.searchParams.set("account_id",config.account);
  const response = await fetch(target,{ method:"POST",redirect:"error",signal:AbortSignal.timeout(15_000),
    headers:{ Authorization:`Basic ${Buffer.from(`${config.client}:${config.clientSecret}`).toString("base64")}` } });
  if (!response.ok) throw new ProviderError("zoom_authentication",response.status>=500||response.status===429);
  const json = await response.json();
  if (typeof json.access_token !== "string") throw new ProviderError("zoom_token_missing",false);
  token=json.access_token;
  expires=Date.now()+Math.max(0,(Number(json.expires_in)||0)-90)*1000;
  return token;
}
async function metadata(url,init={},provider="zoom") {
  const response = await fetch(url,{ ...init,redirect:"error",signal:AbortSignal.timeout(20_000) });
  if (!response.ok && !(init.method==="DELETE" && response.status===404)) {
    throw new ProviderError(`${provider}_http_${response.status}`,response.status===429 || response.status>=500);
  }
  return response.status===204 || init.method==="DELETE" ? undefined : response.json();
}
async function zoom(path,method="GET",body) {
  return metadata(`https://api.zoom.us/v2/${path}`,{method,headers:{
    Authorization:`Bearer ${await zoomToken()}`,...(body ? {"Content-Type":"application/json"} : {}),
  },...(body ? {body:JSON.stringify(body)} : {})});
}
function bunny(path="",method="GET",body) {
  return metadata(`${bunnyBase}${path}`,{method,headers:{AccessKey:config.bunnyKey,
    ...(body ? {"Content-Type":"application/json"} : {})},...(body ? {body:JSON.stringify(body)} : {})},"bunny");
}
function finish(job,operation,fields={}) {
  return rpc("lms_zoom_finish",{ target:job.id,ticket:job.lease,operation,fields });
}
async function advance(job,operation,fields={}) {
  if (!await finish(job,operation,fields)) throw new ProviderError("lease_lost",false);
}
function meetingFields(job) {
  const start = new Date(job.starts_at);
  const duration = job.ends_at ? Math.ceil((Date.parse(job.ends_at)-start.getTime())/60_000) : 60;
  if (!Number.isFinite(start.getTime()) || duration<1 || duration>1440) throw new ProviderError("invalid_schedule",false);
  return {topic:job.title,agenda:job.description,type:2,start_time:start.toISOString(),duration,timezone:"UTC",
    settings:{waiting_room:true,join_before_host:false,auto_recording:env.ZOOM_AUTO_RECORD_CLOUD==="true"?"cloud":"none"}};
}
async function meetingJob(job) {
  if (job.kind==="cancel") {
    if (job.meeting) await zoom(`meetings/${job.meeting}`,"DELETE");
    await advance(job,"cancelled");
    return;
  }
  if (job.kind==="create") {
    if (!config.host) throw new ProviderError("zoom_host_not_configured",false);
    const payload = meetingFields(job);
    if (job.allocation_started) { await advance(job,"review",{ code:"ambiguous_zoom_creation" }); return; }
    await zoomToken();
    await advance(job,"allocation");
    job.allocation_started=true;
    const created = await zoom(`users/${encodeURIComponent(config.host)}/meetings`,"POST",payload);
    const id=String(created?.id ?? "");
    const join=normalisedAttendee(created?.join_url);
    if (!/^\d{9,15}$/.test(id)||!join) throw new ProviderError("invalid_zoom_meeting",false);
    await advance(job,"meeting_ready",{meeting:id,join_url:join});
    return;
  }
  if (!/^\d{9,15}$/.test(job.meeting ?? "")) throw new ProviderError("invalid_zoom_meeting",false);
  if (job.kind==="scan") {
    const result=await zoom(`meetings/${job.meeting}/recordings`);
    if (String(result?.id)!==job.meeting || !/^[A-Za-z0-9+/_=-]{8,120}$/.test(result?.uuid ?? "")) {
      throw new ProviderError("invalid_recording_instance",false);
    }
    const files=recordingFiles(result.recording_files);
    if (!files.length) throw new ProviderError("zoom_recording_unavailable",true);
    await rpc("lms_zoom_enqueue_recordings",{meeting:job.meeting,instance:result.uuid,files});
    await advance(job,"scan_done");
    return;
  }
  if (job.kind==="sync") await zoom(`meetings/${job.meeting}`,"PATCH",meetingFields(job));
  const result = await zoom(`meetings/${job.meeting}`);
  const join=normalisedAttendee(result?.join_url);
  if (result?.type!==2 || String(result.id)!==job.meeting || !join) {
    throw new ProviderError("unsupported_or_invalid_meeting",false);
  }
  if (job.kind==="associate" && (!Number.isFinite(Date.parse(result.start_time)) || Math.abs(Date.parse(result.start_time)-Date.parse(job.starts_at))>60_000)) {
    throw new ProviderError("meeting_start_does_not_match",false);
  }
  await advance(job,"meeting_ready",{meeting:job.meeting,join_url:join});
}
function checkedDownload(value) {
  let url;
  try { url = new URL(value); } catch { throw new ProviderError("invalid_recording_url",false); }
  if (url.protocol!=="https:" || !/(^|\.)zoom\.(us|gov)$/.test(url.hostname) || url.port || url.username || url.password) {
    throw new ProviderError("unsupported_recording_host",false);
  }
  return url;
}
async function download(recording, filename, signal) {
  let url=checkedDownload(recording.download_url);
  const source=url.origin;
  const access=await zoomToken();
  for (let step=0;step<5;step++) {
    const response=await fetch(url,{ redirect:"manual",signal,headers:url.origin===source ? { Authorization:`Bearer ${access}` } : {} });
    if (response.status>=300 && response.status<400 && response.headers.has("location")) {
      await response.body?.cancel();
      url=checkedDownload(new URL(response.headers.get("location"),url).href);
      continue;
    }
    if (!response.ok || !response.body) throw new ProviderError(`zoom_download_${response.status}`,response.status>=500||response.status===429);
    if (Number(response.headers.get("content-length"))>config.maxBytes) {
      await response.body.cancel(); throw new ProviderError("recording_too_large",false);
    }
    let total=0;
    let header=Buffer.alloc(0);
    await pipeline(Readable.fromWeb(response.body),new Transform({ transform(chunk,_,next) {
      total+=chunk.length;
      if (total>config.maxBytes) return next(new ProviderError("recording_too_large",false));
      if (header.length<16) header=Buffer.concat([header,chunk.subarray(0,16-header.length)]);
      return next(null,chunk);
    }}),createWriteStream(filename,{ mode:0o600 }),{signal});
    if (header.length<12 || header.subarray(4,8).toString()!=="ftyp") throw new ProviderError("recording_not_mp4",false);
    return total;
  }
  throw new ProviderError("zoom_redirect_limit",false);
}
async function recordingJob(job) {
  if (job.bunny_guid) {
    const current=await bunny(`/${job.bunny_guid}`);
    if ([3,4].includes(current?.status)) {
      await advance(job,"ready",{provider:`bunny-stream:${config.library}`,duration:Number.isSafeInteger(current.length)&&current.length>0?current.length:null});
      return;
    }
    if ([1,2,7].includes(current?.status)) { await advance(job,"processing"); return; }
    if ([5,8,32].includes(current?.status)) {
      if (job.stage==="processing") { await advance(job,"failed",{code:"bunny_encoding_failed"}); return; }
    }
    if (job.stage==="processing" && job.bunny_guid) { await advance(job,"processing"); return; }
  } else if (job.allocation_started) {
    await advance(job,"review",{code:"ambiguous_bunny_allocation"});
    return;
  }
  if (!/^[A-Za-z0-9+/_=-]{8,120}$/.test(job.zoom_instance ?? "")) throw new ProviderError("invalid_recording_instance",false);
  const instance=encodeURIComponent(job.zoom_instance);
  const encoded=job.zoom_instance.startsWith("/") || job.zoom_instance.includes("//") ? encodeURIComponent(instance) : instance;
  const result=await zoom(`meetings/${encoded}/recordings`);
  const recording=result?.recording_files?.find(x=>x.id===job.zoom_file && x.file_type==="MP4" && x.status==="completed");
  if (!recording) throw new ProviderError("zoom_recording_unavailable",true);
  if (Number(recording.file_size)>config.maxBytes) throw new ProviderError("recording_too_large",false);
  const dir=await mkdtemp(resolve(env.ZOOM_WORKER_TMPDIR ?? tmpdir(),"academy-zoom-"));
  const filename=resolve(dir,"recording.mp4");
  const signal=AbortSignal.timeout(35*60_000);
  try {
    const length=await download(recording,filename,signal);
    if (length !== (await stat(filename)).size) throw new ProviderError("recording_size_mismatch",true);
    if (!job.bunny_guid) {
      await advance(job,"allocation");
      job.allocation_started=true;
      const created=await bunny("","POST",{title:`${job.title.slice(0,100)} recording [${job.id}]`});
      if (!uuid.test(created?.guid ?? "")) throw new ProviderError("invalid_bunny_guid",false);
      await advance(job,"asset",{guid:created.guid});
      job.bunny_guid=created.guid;
    }
    const file=createReadStream(filename);
    try {
      const response=await fetch(`${bunnyBase}/${job.bunny_guid}`,{
        method:"PUT",body:file,duplex:"half",signal,redirect:"error",headers:{AccessKey:config.bunnyKey,
          "Content-Type":"application/octet-stream","Content-Length":String(length)},
      });
      await response.body?.cancel();
      if (!response.ok) throw new ProviderError(`bunny_upload_${response.status}`,response.status>=500||response.status===429);
    } finally {file.destroy();}
    await advance(job,"processing");
  } finally { await rm(dir,{ recursive:true,force:true }); }
}
async function run() {
  for (;;) {
    const [job]=await rpc("lms_zoom_claim");
    if (!job) break;
    try {
      if (job.kind==="recording") await recordingJob(job);
      else await meetingJob(job);
    } catch (error) {
      if (error?.message==="lease_lost") continue;
      const code=error instanceof ProviderError ? error.message : "provider_transport_error";
      const uncertain=job.allocation_started && (job.kind==="create" || (!job.bunny_guid && job.kind==="recording"));
      await finish(job,uncertain ? "review" : error instanceof ProviderError && !error.retry ? "failed" : "retry",{code});
      process.stderr.write(`Zoom job ${job.id}: ${code}\n`);
    }
  }
}
run().catch(() => {
  process.stderr.write("Zoom worker could not access its job queue.\n");
  process.exitCode=1;
});
