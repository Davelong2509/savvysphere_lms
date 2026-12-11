import { notFound } from "next/navigation";
import { ButtonLink, PageTitle, Panel } from "@/components/ui";
import { requireIdentity } from "@/features/auth/identity";
import { validUuid } from "@/features/auth/policy";
import { serviceClient } from "@/features/auth/client";
import { bunnySettings } from "@/features/video/bunny";
import { signedPlayback } from "@/features/video/policy";

export default async function RecordingPage({ params }: {params:Promise<{recording:string}>}) {
  const {recording}=await params;
  if (!validUuid(recording)) notFound();
  const user=await requireIdentity();
  const visible=await user.client.from("zoom_recordings").select("id,title,video_asset_id,status").eq("id",recording).maybeSingle();
  if (!visible.data?.video_asset_id || visible.data.status!=="ready") notFound();
  const config=bunnySettings();
  if (!config) return <Panel className="content-panel"><PageTitle title={visible.data.title} description="Protected video hosting is temporarily unavailable." /></Panel>;
  const asset=await serviceClient().from("video_assets").select("provider_asset_id,status")
    .eq("id",visible.data.video_asset_id).eq("provider",config.provider).maybeSingle();
  const source=asset.data?.status==="ready" ? signedPlayback(config.library,asset.data.provider_asset_id,config.key) : null;
  if (!source) notFound();
  return <div className="content-flow">
    <PageTitle title={visible.data.title} eyebrow="Class recording"><ButtonLink href="/student/calendar" tone="secondary">Back to schedule</ButtonLink></PageTitle>
    <Panel className="content-panel">
      <iframe title={visible.data.title} src={source} allow="accelerometer; gyroscope; encrypted-media; picture-in-picture"
        allowFullScreen style={{width:"100%",aspectRatio:"16 / 9",border:0}} />
      <p className="muted">Reload this page if your playback link has expired.</p>
    </Panel>
  </div>;
}
