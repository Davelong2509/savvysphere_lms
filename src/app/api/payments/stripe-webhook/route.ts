import { after } from "next/server";
import type Stripe from "stripe";
import { serviceClient } from "@/features/auth/client";
import { validUuid } from "@/features/auth/policy";
import { deliverCheckoutEmail, eventOrder, paymentEvents, paymentOrder, paymentSetup, reconcileStripe, stripeTest } from "@/features/payments/stripe";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };
const maxBytes = 1024 * 1024;

export async function POST(request: Request) {
  const setup = paymentSetup();
  if (!setup) return new Response(null, { status: 503, headers });
  const signature = request.headers.get("stripe-signature");
  if (!signature || signature.length > 4096 || !request.body) return new Response(null, { status: 400, headers });
  if (Number(request.headers.get("content-length")) > maxBytes) return new Response(null, { status: 413, headers });
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return new Response(null, { status: 413, headers });
    }
    chunks.push(chunk.value);
  }
  let event: Stripe.Event;
  try { event = stripeTest().webhooks.constructEvent(Buffer.concat(chunks), signature, setup.webhook); }
  catch { return new Response(null, { status: 400, headers }); }
  if (event.livemode !== false) return new Response(null, { status: 400, headers });
  if (!paymentEvents.has(event.type)) return new Response(null, { status: 204, headers });
  let linked = false;
  try {
    const target = await eventOrder(event);
    if (!validUuid(target)) return new Response(null, { status: 204, headers });
    const order = await paymentOrder(target);
    if (!order) return new Response(null, { status: 204, headers });
    linked = true;
    await reconcileStripe(order, event);
    after(async () => { try { await deliverCheckoutEmail(target); } catch { /* Queue retains the attempt for retry. */ } });
    return new Response(null, { status: 204, headers });
  } catch {
    if (linked) {
      try {
        await serviceClient().rpc("lms_checkout_event_failed", {
          event_id: event.id, event_type: event.type, event_time: new Date(event.created * 1000).toISOString(),
        });
      } catch { /* Stripe will retry the event. */ }
    }
    // Stripe retries transient and out-of-order attempts. Never acknowledge undurable updates.
    return new Response(null, { status: 503, headers });
  }
}
