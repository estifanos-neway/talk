import { requestUserId, unauthorized } from "@/lib/auth";
import { BillingError, billingEnabled, openPortal } from "@/lib/billing";
import { guardRate } from "@/lib/limits/rate";

/** The Stripe customer portal (card, receipts, cancel Pro): `{ back?: "/plan" }` answers `{ url }`. */
export async function POST(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const limited = await guardRate(request, "billing", userId);
  if (limited) return limited;
  if (!billingEnabled()) return Response.json({ error: "Payments aren't open yet.", action: null }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as { back?: unknown };
  try {
    return Response.json({ url: await openPortal(userId, { back: typeof body.back === "string" ? body.back : null, origin: new URL(request.url).origin }) });
  } catch (err) {
    if (err instanceof BillingError) return Response.json({ error: err.message, action: err.action }, { status: 404 });
    console.error("[billing] portal:", err);
    return Response.json({ error: "Stripe didn't answer just now. Please try again in a minute.", action: null }, { status: 502 });
  }
}
