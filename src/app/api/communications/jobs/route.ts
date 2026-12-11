import { timingSafeEqual } from "node:crypto";
import { serviceClient } from "@/features/auth/client";
import { accountOrigin } from "@/features/auth/config";
import { allowedRecipient, deliverAcademyEmail, emailMode } from "@/features/communications/provider";
import { renderAcademyEmail, safeActionPath } from "@/features/communications/templates";

export const runtime = "nodejs";
export const maxDuration = 30;

async function run(request: Request) {
  const secret = process.env.CRON_SECRET;
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || secret.length < 24 || received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return new Response(null, { status: 401 });
  }
  const client = serviceClient();
  const [notice, cleanup] = await Promise.all([client.rpc("lms_collect_learning_notices"),client.rpc("lms_prune_auth_rate")]);
  if (notice.error || cleanup.error) return new Response(null, { status: 503 });
  const mode = emailMode();
  if (mode === "disabled") return Response.json({ mode });
  const origin = accountOrigin();
  const claimed = await client.rpc("lms_claim_communication_jobs", { batch: 8 });
  if (claimed.error) return new Response(null, { status: 503 });
  const completed = await Promise.all(claimed.data.map(async (job) => {
    const path = safeActionPath(job.action_path);
    const message = path && renderAcademyEmail(job.template, job.title, new URL(path, origin));
    const result = !message || !job.address ? { outcome: "suppressed" }
      : mode === "capture" ? { outcome: "simulated" }
        : (job.sandbox && process.env.PAYMENT_TEST_EMAILS !== "true") || !allowedRecipient(job.address)
          ? { outcome: "suppressed" } : await deliverAcademyEmail(job.address, job.idempotency_key, message);
    return client.rpc("lms_finish_communication_job", {
      target: job.id, ticket: job.lease, outcome: result.outcome,
      ...("receipt" in result && result.receipt ? { receipt: result.receipt } : {}),
    });
  }));
  if (completed.some((item) => item.error)) return new Response(null, { status: 503 });
  return Response.json({ mode, processed: completed.length });
}
export const POST = run;
export const GET = run;
