import { billingEnabled, handleEvent, verifyWebhook } from "@/lib/billing";
import { guardRate } from "@/lib/limits/rate";

/**
 * Stripe's webhook: payments, renewals, failed cards, cancellations and refunds (src/lib/billing). Stripe retries
 * anything that doesn't answer 2xx, so a failure on our side answers 500 and the event comes again; applying an
 * event twice is harmless.
 */
export async function POST(request: Request) {
  if (!billingEnabled()) return Response.json({ error: "Payments are not set up." }, { status: 503 });
  const raw = await request.text();
  const event = await verifyWebhook(raw, request.headers.get("stripe-signature"));
  if (!event) {
    const limited = await guardRate(request, "api", null);
    return limited ?? Response.json({ error: "Not a Stripe event." }, { status: 400 });
  }
  try {
    const note = await handleEvent(event);
    console.log(`[billing] ${event.type} ${event.id}: ${note}`);
    return Response.json({ ok: true });
  } catch (err) {
    console.error(`[billing] ${event.type} ${event.id} failed:`, err);
    return Response.json({ error: "Could not apply the event." }, { status: 500 });
  }
}
