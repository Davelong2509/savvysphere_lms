import "server-only";
import { declaredTier } from "@/features/security/deployment";

export function emailMode() {
  const value = process.env.EMAIL_DELIVERY_MODE;
  return value === "resend" || value === "capture" ? value : "disabled";
}

export function allowedRecipient(address: string) {
  const permitted = (process.env.EMAIL_TEST_RECIPIENTS ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (declaredTier() !== "staging" && process.env.VERCEL_ENV === "production" && permitted.length === 0) return true;
  return permitted.includes(address.toLowerCase());
}

export async function deliverAcademyEmail(address: string, key: string, message: { subject: string; text: string; html: string }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return { outcome: "retry" as const };
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ from, to: [address], ...message }), cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      const detail: { name?: string } = await response.json().catch(() => ({}));
      const retry = response.status >= 500 || response.status === 429 ||
        (response.status === 409 && detail.name === "concurrent_idempotent_requests");
      return { outcome: retry ? "retry" as const : "failed" as const };
    }
    const result: { id?: unknown } = await response.json();
    return typeof result.id === "string" ? { outcome: "accepted" as const, receipt: result.id } : { outcome: "retry" as const };
  } catch {
    return { outcome: "retry" as const };
  }
}
