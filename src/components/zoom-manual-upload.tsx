"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { manageManualRecording } from "@/features/zoom/actions";

export function ZoomManualUpload({ session, recordings }: { session: string; recordings: { id:string; title:string; status:string }[] }) {
  const [busy,setBusy]=useState(false);
  const [progress,setProgress]=useState<number>();
  const [message,setMessage]=useState("");
  const router=useRouter();
  async function submit(form: FormData) {
    const file=form.get("video");
    const operation=form.get("operation");
    if ((operation==="create" || operation==="resume") && (!(file instanceof File) || file.size<=0)) {
      setMessage("Choose a video file.");
      return;
    }
    form.delete("video");
    setBusy(true);
    setMessage("");
    setProgress(undefined);
    try {
      const result=await manageManualRecording(session,form);
      if (result.error) {setMessage(result.error);return;}
      if (result.upload && result.asset && file instanceof File && file.size) {
        const {Upload}=await import("tus-js-client");
        const asset=result.asset;
        await new Promise<void>((resolve,reject)=>{
          const upload=new Upload(file,{
            endpoint:"https://video.bunnycdn.com/tusupload",chunkSize:8*1024*1024,retryDelays:[0,1000,3000,5000],
            headers:result.upload,metadata:{filetype:file.type,title:file.name},
            fingerprint:async()=>`zoom:${asset}:${file.name}:${file.size}:${file.lastModified}`,
            removeFingerprintOnSuccess:true,onProgress:(done,total)=>setProgress(Math.floor(done/total*100)),onSuccess:()=>resolve(),onError:reject,
          });
          void upload.findPreviousUploads().then(([previous])=>{if(previous) upload.resumeFromPreviousUpload(previous);upload.start();}).catch(reject);
        });
        const status=new FormData();
        status.set("operation","status");status.set("asset",asset);
        const checked=await manageManualRecording(session,status);
        setMessage(checked.notice ?? "Upload complete. Refresh status before publishing.");
      } else setMessage(result.notice ?? "Select a video file.");
    } catch {setMessage("Upload interrupted. Choose the same file to resume.");}
    finally {setBusy(false);router.refresh();}
  }
  return <div className="content-flow">
    <form action={submit} className="settings-form"><input name="operation" type="hidden" value="create" />
      <label className="field">Recording title<input name="title" maxLength={150} required /></label>
      <label className="field">Video file<input name="video" type="file" accept="video/*,.mp4" required /></label>
      <button className="button button--primary" disabled={busy}>Upload manually to Bunny Stream</button>
    </form>
    {recordings.map((row)=><div key={row.id}>
      {row.status==="pending" && <form action={submit} className="settings-form"><input type="hidden" name="asset" value={row.id} />
        <label className="field">Original file for {row.title}<input name="video" type="file" accept="video/*,.mp4" required /></label>
        <button className="button button--secondary" disabled={busy} name="operation" value="resume">Resume upload</button></form>}
      <form action={submit}><input name="asset" type="hidden" value={row.id} />
        <button className="button button--secondary" disabled={busy} name="operation" value="status">Refresh {row.title} status</button></form>
    </div>)}
    {progress!==undefined && <progress max={100} value={progress} aria-label="Recording upload progress" />}
    <p role="status">{message}</p>
  </div>;
}
