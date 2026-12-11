import { createHash } from "node:crypto";
import { validUuid } from "@/features/auth/policy";

export const playerOrigin = "https://player.mediadelivery.net";
export const playbackLifetime = 300;
export const hash = (input: string) => createHash("sha256").update(input).digest("hex");

export function signedPlayback(library: string, video: string, key: string, now = Date.now()) {
  if (!/^\d+$/.test(library) || !validUuid(video) || !key) return null;
  const expires = Math.floor(now / 1000) + playbackLifetime;
  const url = new URL(`/embed/${library}/${video}`, playerOrigin);
  url.searchParams.set("expires", String(expires));
  url.searchParams.set("token", hash(`${key}${video}${expires}`));
  return url.toString();
}

export function processingState(status: number) {
  if ([5, 8, 32].includes(status)) return "failed";
  if (status === 3 || status === 4) return "ready";
  return status === 0 || status === 6 ? "pending" : "processing";
}
