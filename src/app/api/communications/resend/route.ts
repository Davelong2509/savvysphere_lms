import { readBoundedText } from "@/features/security/body";
import { serviceClient } from "@/features/auth/client";
import { validUuid } from "@/features/auth/policy";
import { verifiedWebhook } from "@/features/communications/webhook";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return new Response(null, { status: 503 });
  const raw = await readBoundedText(request, 128_000);
  if (raw === null) return new Response(null, { status: 413 });
  if (!verifiedWebhook(raw, request.headers, secret, Date.now())) return new Response(null, { status: 400 });
  let event: { type?: unknown; data?: { email_id?: unknown } };
  try { event = JSON.parse(raw); } catch { return new Response(null, { status: 400 }); }
  const state = event?.type === "email.delivered" ? "delivered" : event?.type === "email.bounced" ? "bounced"
    : event?.type === "email.failed" ? "failed" : null;
  if (!state) return new Response(null, { status: 204 });
  if (!validUuid(event.data?.email_id)) return new Response(null, { status: 400 });
  const { error } = await serviceClient().rpc("lms_record_email_delivery", { message: event.data.email_id, state });
  return new Response(null, { status: error ? 503 : 204 });
}
