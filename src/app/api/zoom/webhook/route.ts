import { readBoundedText } from "@/features/security/body";
import { serviceClient } from "@/features/auth/client";
import { recordingFiles, verifyZoom, zoomHmac } from "@/features/zoom/policy";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const secret = process.env.ZOOM_WEBHOOK_SECRET_TOKEN;
  const account = process.env.ZOOM_ACCOUNT_ID;
  if (!secret || !account || !process.env.SUPABASE_SECRET_KEY) return new Response(null,{ status:503 });
  const raw = await readBoundedText(request, 512_000);
  if (raw === null) return new Response(null,{ status:413 });
  let event: { event?: string; payload?: { plainToken?: unknown; account_id?: unknown; object?: {
    id?: unknown; uuid?: unknown; recording_files?: unknown;
  } } };
  try { event = JSON.parse(raw); } catch { return new Response(null,{ status:400 }); }
  if (!event || typeof event !== "object") return new Response(null,{ status:400 });
  if (event.event === "endpoint.url_validation") {
    const token = event.payload?.plainToken;
    if (typeof token !== "string" || !/^[A-Za-z0-9_.=-]{1,250}$/.test(token)) return new Response(null,{ status:400 });
    return Response.json({ plainToken:token,encryptedToken:zoomHmac(secret,token) });
  }
  if (!verifyZoom(raw,request.headers.get("x-zm-request-timestamp"),request.headers.get("x-zm-signature"),secret,Date.now())) {
    return new Response(null,{ status:401 });
  }
  if (event.event !== "recording.completed" || event.payload?.account_id !== account) return new Response(null,{ status:204 });
  const object = event.payload.object;
  const meeting = String(object?.id ?? "");
  const instance = object?.uuid;
  if (!/^\d{9,15}$/.test(meeting) || typeof instance !== "string" || !/^[A-Za-z0-9+/_=-]{8,120}$/.test(instance)) {
    return new Response(null,{ status:400 });
  }
  const files = recordingFiles(object?.recording_files);
  if (!files.length) return new Response(null,{ status:204 });
  const result = await serviceClient().rpc("lms_zoom_enqueue_recordings",{ meeting,instance,files });
  return new Response(null,{ status:result.error ? 503 : 204 });
}
