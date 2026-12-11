import { createHmac, timingSafeEqual } from "node:crypto";

export function zoomHmac(secret: string, message: string) {
  return createHmac("sha256",secret).update(message).digest("hex");
}

export function verifyZoom(raw: string, timestamp: string | null, signature: string | null, secret: string, now: number) {
  if (!timestamp || !/^\d{10}$/.test(timestamp) || Math.abs(now - Number(timestamp)*1000)>300_000
    || !signature || !/^v0=[0-9a-f]{64}$/.test(signature)) return false;
  const expected = `v0=${zoomHmac(secret,`v0:${timestamp}:${raw}`)}`;
  return timingSafeEqual(Buffer.from(signature),Buffer.from(expected));
}

export function attendeeUrl(value: string | null) {
  return value && /^https:\/\/([a-z0-9-]+\.)*zoom\.(us|gov)\/j\/\d{6,15}(\?pwd=[A-Za-z0-9_%.~-]+)?$/.test(value) ? value : null;
}

export function normalisedAttendee(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url=new URL(value);
    if (url.protocol!=="https:" || url.username || url.password || url.port || url.hash) return null;
    const password=url.searchParams.get("pwd");
    url.search="";
    if (password) url.searchParams.set("pwd",password);
    return attendeeUrl(url.href);
  } catch { return null; }
}

export function recordingFiles(value: unknown) {
  if (!Array.isArray(value)) return [];
  const rank = ["shared_screen_with_speaker_view","shared_screen_with_gallery_view","shared_screen","active_speaker","gallery_view"];
  const byStart = new Map<string,{ id: string; priority: number }>();
  for (const file of value.slice(0,300)) {
    if (!file || typeof file !== "object" || file.file_type !== "MP4" || file.status !== "completed"
      || typeof file.id !== "string" || !/^[A-Za-z0-9_-]{8,120}$/.test(file.id)) continue;
    const start = typeof file.recording_start === "string" ? file.recording_start.slice(0,40) : file.id;
    const priority = rank.includes(file.recording_type) ? rank.indexOf(file.recording_type) : rank.length;
    const existing = byStart.get(start);
    if (!existing || priority < existing.priority) byStart.set(start,{ id:file.id,priority });
  }
  return [...new Set([...byStart.values()].map(({id})=>id))].slice(0,100);
}

export function joinWindow(starts: string, ends: string | null, now: number) {
  const start = Date.parse(starts);
  return now >= start-20*60_000 && now <= (ends ? Date.parse(ends) : start+2*60*60_000);
}
