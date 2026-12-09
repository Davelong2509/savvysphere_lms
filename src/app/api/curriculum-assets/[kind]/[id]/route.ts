import { authConfig, previewMode } from "@/features/auth/config";
import { identity } from "@/features/auth/identity";
import { accessStatus, validUuid } from "@/features/auth/policy";
import { byteRange } from "@/features/curriculum/files";

export const dynamic = "force-dynamic";
const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const user = previewMode() ? null : await identity();
  const status = accessStatus(user?.context);
  if (!user || status !== 200) return new Response(null, { status, headers: privateHeaders });
  const { kind, id } = await params;
  if (!validUuid(id) || (kind !== "cover" && kind !== "media")) return new Response(null, { status: 404, headers: privateHeaders });
  if (kind === "cover") {
    const { data: programme } = await user.client.from("programmes").select("cover_key").eq("id", id).maybeSingle();
    if (!programme?.cover_key) return new Response(null, { status: 404, headers: privateHeaders });
    const { data } = await user.client.storage.from("lms-programme-covers").download(programme.cover_key);
    const extension = programme.cover_key.split(".").pop();
    const mime = extension === "jpg" ? "image/jpeg" : extension === "png" ? "image/png" : "image/webp";
    return new Response(data, { status: data ? 200 : 404, headers: { ...privateHeaders, "Content-Type": mime } });
  }

  const { data: media } = await user.client.from("lesson_media").select("object_key,mime_type").eq("lesson_id", id).maybeSingle();
  const config = authConfig();
  if (!media || !config) return new Response(null, { status: 404, headers: privateHeaders });
  const range = byteRange(request.headers.get("Range"));
  if (range === null) return new Response(null, { status: 416, headers: privateHeaders });

  // This method is used only to forward the token of the identity already verified above.
  const { data: { session } } = await user.client.auth.getSession();
  if (!session) return new Response(null, { status: 401, headers: privateHeaders });
  const path = media.object_key.split("/").map(encodeURIComponent).join("/");
  const upstream = await fetch(new URL(`/storage/v1/object/authenticated/lms-lesson-media/${path}`, config.url), {
    headers: { apikey: config.key, Authorization: `Bearer ${session.access_token}`, ...(range ? { Range: range } : {}) },
    cache: "no-store", redirect: "error", signal: request.signal,
  }).catch(() => null);
  if (!upstream || (!upstream.ok && upstream.status !== 416)) return new Response(null, { status: upstream ? 404 : 503, headers: privateHeaders });
  const headers = new Headers({ ...privateHeaders, "Content-Type": media.mime_type });
  for (const key of ["Accept-Ranges", "Content-Range", "Content-Length"]) {
    const value = upstream.headers.get(key);
    if (value) headers.set(key, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
