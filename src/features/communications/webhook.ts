import { createHmac, timingSafeEqual } from "node:crypto";

export function verifiedWebhook(raw: string, headers: Headers, secret: string, now: number) {
  const id = headers.get("svix-id");
  const time = headers.get("svix-timestamp");
  const signatures = headers.get("svix-signature");
  if (!id || !time || !signatures || !/^\d{1,12}$/.test(time) || Math.abs(now - Number(time) * 1000) > 300_000
    || !/^whsec_[A-Za-z0-9+/=]+$/.test(secret)) return false;
  const key = Buffer.from(secret.slice(6), "base64");
  if (key.length < 16) return false;
  const expected = createHmac("sha256", key).update(`${id}.${time}.${raw}`).digest();
  return signatures.split(/\s+/).some((entry) => {
    if (!entry.startsWith("v1,")) return false;
    const supplied = Buffer.from(entry.slice(3), "base64");
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  });
}
