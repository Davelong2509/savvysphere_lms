import { timingSafeEqual } from "node:crypto";
import { serviceClient } from "@/features/auth/client";
import { accountOrigin, authConfig, previewMode } from "@/features/auth/config";
import { declaredTier } from "@/features/security/deployment";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const secret = process.env.LMS_READINESS_TOKEN;
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  if (!secret || secret.length < 32 || expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return new Response(null, { status: 404, headers });
  }
  let database = false;
  let origin = false;
  try { accountOrigin(); origin = true; } catch { /* Missing or invalid application origin. */ }
  if (authConfig() && !previewMode()) {
    try {
      const result = await serviceClient().rpc("lms_stage_schema");
      database = result.data === "phase-11" && !result.error;
    } catch { /* An incomplete deployment cannot pass readiness. */ }
  }
  const rateLimit = (process.env.LMS_RATE_LIMIT_SECRET?.length ?? 0) >= 32;
  const ready = database && origin && rateLimit;
  return Response.json({ ready, database, origin, rateLimit, tier: declaredTier() }, { status: ready ? 200 : 503, headers });
}
