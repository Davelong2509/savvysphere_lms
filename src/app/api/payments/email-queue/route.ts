import { deliverCheckoutEmail, isQueueAuthorised, paymentSetup } from "@/features/payments/stripe";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (!isQueueAuthorised(request.headers.get("authorization"))) return new Response(null, { status: 401, headers });
  if (!paymentSetup() || process.env.PAYMENT_TEST_EMAILS !== "true" || !process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    return new Response(null, { status: 503, headers });
  }
  try {
    await deliverCheckoutEmail();
    return new Response(null, { status: 204, headers });
  } catch { return new Response(null, { status: 503, headers }); }
}
