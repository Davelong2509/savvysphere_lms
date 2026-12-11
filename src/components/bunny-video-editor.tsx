"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { manageVideo } from "@/features/video/actions";

type Asset = { id: string; status: string; duration_seconds: number | null };

export function BunnyVideoEditor({ lesson, assets }: { lesson: string; assets: Asset[] }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number>();
  async function submit(form: FormData) {
    if (busy) return;
    setBusy(true);
    setProgress(undefined);
    try {
      const operation = form.get("operation");
      const file = form.get("video");
      form.delete("video");
      const upload = operation === "create" || operation === "resume";
      if (upload && (!(file instanceof File) || !file.size || !/^video\//.test(file.type))) {
        setMessage("Choose a video file.");
        return;
      }
      const result = await manageVideo(lesson, form);
      if (result.error) { setMessage(result.error); return; }
      if (result.upload && result.asset && file instanceof File) {
        const { Upload } = await import("tus-js-client");
        const asset = result.asset;
        await new Promise<void>((resolve, reject) => {
          const transfer = new Upload(file, {
            endpoint: "https://video.bunnycdn.com/tusupload",
            chunkSize: 8 * 1024 * 1024,
            retryDelays: [0, 1000, 3000, 5000],
            headers: result.upload,
            metadata: { filetype: file.type, title: String(form.get("title") || file.name) },
            fingerprint: async () => `academy-bunny:${asset}:${file.name}:${file.size}:${file.lastModified}`,
            removeFingerprintOnSuccess: true,
            onProgress: (sent, total) => setProgress(Math.floor(sent / total * 100)),
            onError: reject,
            onSuccess: () => resolve(),
          });
          void transfer.findPreviousUploads().then(([previous]) => {
            if (previous) transfer.resumeFromPreviousUpload(previous);
            transfer.start();
          }).catch(reject);
        });
        const status = new FormData();
        status.set("asset", asset);
        status.set("operation", "status");
        const update = await manageVideo(lesson, status);
        setMessage(update.notice ?? "Upload complete. Refresh status to check processing.");
      } else setMessage(result.notice ?? "");
    } catch {
      setMessage("Upload interrupted. Select the same file under Resume upload to continue.");
    } finally {
      setBusy(false);
      router.refresh();
    }
  }
  return <div className="content-flow">
    <form action={submit} className="content-flow">
      <fieldset disabled={busy}>
        <input type="hidden" name="operation" value="create" />
        <label className="field">Video title<input name="title" required maxLength={120} /></label>
        <label className="field">Video file<input name="video" type="file" accept="video/*" required /></label>
        <button className="button button--primary">{assets.length ? "Upload replacement" : "Upload video"}</button>
      </fieldset>
    </form>
    {progress !== undefined && <progress aria-label="Video upload progress" max={100} value={progress} />}
    <p role="status">{message}</p>
    {assets.map((asset, index) => <details key={asset.id}>
      <summary>Video version {assets.length - index} · {asset.status}{asset.duration_seconds ? ` · ${asset.duration_seconds}s` : ""}</summary>
      {asset.status === "pending" && <form action={submit}>
        <input type="hidden" name="asset" value={asset.id} />
        <label className="field">Same video file<input name="video" type="file" accept="video/*" required /></label>
        <button disabled={busy} name="operation" value="resume">Resume upload</button>
      </form>}
      <form action={submit}>
        <input type="hidden" name="asset" value={asset.id} />
        <button disabled={busy} name="operation" value="status">Refresh processing status</button>{" "}
        <button disabled={busy} name="operation" value="archive">Remove from lesson</button>
      </form>
      <form action={submit}>
        <input type="hidden" name="asset" value={asset.id} />
        <label className="field">New video title<input name="title" maxLength={120} required /></label>
        <button disabled={busy} name="operation" value="title">Update title</button>
      </form>
      <form action={submit}>
        <input type="hidden" name="asset" value={asset.id} />
        <label className="field">Language code<input name="language" placeholder="en" required pattern="[A-Za-z]{2,3}" /></label>
        <label className="field">Caption label<input name="label" maxLength={80} required /></label>
        <label className="field">WebVTT caption file<input name="caption" type="file" accept=".vtt" required /></label>
        <button disabled={busy} name="operation" value="caption">Save captions</button>
      </form>
      <form action={submit}>
        <input type="hidden" name="asset" value={asset.id} />
        <label className="field">Thumbnail image<input name="thumbnail" type="file" accept="image/png,image/jpeg" required /></label>
        <button disabled={busy} name="operation" value="thumbnail">Save thumbnail</button>
      </form>
    </details>)}
  </div>;
}
