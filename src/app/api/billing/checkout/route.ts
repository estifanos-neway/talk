import { requestUserId, unauthorized } from "@/lib/auth";
import { BillingError, billingEnabled, startCheckout } from "@/lib/billing";
import { guardRate } from "@/lib/limits/rate";

/**
 * Starts paying: `{ item: "pro" | "top-up", back?: "/pricing" }` answers `{ url }`, Stripe Checkout's address (or the
 * customer portal for someone already on Pro). For the pricing page, the desktop app and scripts; pages can use the
 * form actions in src/app/plan/actions.ts instead. Problems answer `{ error, action }`.
 */
export async function POST(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const limited = await guardRate(request, "billing", userId);
  if (limited) return limited;
  if (!billingEnabled()) return Response.json({ error: "Payments aren't open yet.", action: null }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as { item?: unknown; back?: unknown };
  if (body.item !== "pro" && body.item !== "top-up") return Response.json({ error: 'item must be "pro" or "top-up".', action: null }, { status: 400 });
  try {
    const url = await startCheckout(userId, body.item, { back: typeof body.back === "string" ? body.back : null, origin: new URL(request.url).origin });
    return Response.json({ url });
  } catch (err) {
    if (err instanceof BillingError) return Response.json({ error: err.message, action: err.action }, { status: 403 });
    console.error("[billing] checkout:", err);
    return Response.json({ error: "Stripe didn't answer just now. Nothing was charged. Please try again in a minute.", action: null }, { status: 502 });
  }
}
