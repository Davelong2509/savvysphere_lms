import "server-only";
import { serviceClient } from "@/features/auth/client";

export function bunnySettings() {
  const library = process.env.BUNNY_STREAM_LIBRARY_ID;
  const api = process.env.BUNNY_STREAM_API_KEY;
  const key = process.env.BUNNY_STREAM_EMBED_KEY;
  return process.env.BUNNY_STREAM_PROTECTED === "true" && process.env.SUPABASE_SECRET_KEY && library && /^\d+$/.test(library) && api && key ? { library, api, key, provider: `bunny-stream:${library}` } : null;
}

export async function bunnyRequest(settings: NonNullable<ReturnType<typeof bunnySettings>>, path = "", init: RequestInit = {}) {
  const response = await fetch(`https://video.bunnycdn.com/library/${settings.library}/videos${path}`, {
    ...init,
    headers: { AccessKey: settings.api, ...init.headers },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok && !(init.method === "DELETE" && response.status === 404)) throw new Error("Bunny request failed");
  return response;
}

export async function lessonVideos(lesson: string, provider: string) {
  const { data, error } = await serviceClient().from("lesson_videos")
    .select("position,video_assets!inner(id,provider_asset_id,status,duration_seconds)")
    .eq("lesson_id", lesson).eq("video_assets.provider", provider).order("position", { ascending: false });
  if (error) throw new Error("Video lookup failed");
  return data;
}
