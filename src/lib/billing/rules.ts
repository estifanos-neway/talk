/**
 * Which plan a person's Stripe state gives them. Pure, so the rules can be tested without Stripe or a database.
 *
 * - Pro counts only for a period that was paid: the newest paid invoice's period. A renewal whose card fails does not
 *   extend it (Stripe retries the card; Pro comes back the moment a retry succeeds).
 * - Cancelling in the portal ends Pro at the end of the paid period (the portal only offers that).
 * - A subscription ended early (cancelled now by support, or after a full refund) ends Pro when it ended.
 * - A fully refunded Pro payment ends Pro at the moment of the refund. A partial refund leaves Pro as it was.
 */

export interface SubState {
  id: string;
  status: string;
  cancelAtPeriodEnd: boolean;
  endedAt: Date | null;
}

export interface PaidPeriod {
  /** The subscription the invoice paid for. */
  subscriptionId: string;
  start: Date;
  end: Date;
  /** When the payment was refunded in full, or null. */
  refundedAt: Date | null;
}

export interface PlanState {
  plan: "free" | "pro";
  periodStart: Date | null;
  periodEnd: Date | null;
  subscriptionId: string | null;
  status: string | null;
  cancelAtPeriodEnd: boolean;
}

/**
 * @param current the subscription to show the status of (the newest one still going, else the newest)
 * @param paid the newest paid period, with the subscription it belongs to (`paidSub`)
 */
export function planFromStripe(input: { current: SubState | null; paid: PaidPeriod | null; paidSub: SubState | null }): PlanState {
  const { current, paid, paidSub } = input;
  const show = current ?? paidSub;
  const base = { subscriptionId: show?.id ?? null, status: show?.status ?? null, cancelAtPeriodEnd: show?.cancelAtPeriodEnd ?? false };
  if (!paid) return { plan: "free", periodStart: null, periodEnd: null, ...base };
  let end = paid.end;
  if (paid.refundedAt && paid.refundedAt < end) end = paid.refundedAt;
  if (paidSub?.endedAt && paidSub.endedAt < end) end = paidSub.endedAt;
  if (end < paid.start) end = paid.start;
  return { plan: "pro", periodStart: paid.start, periodEnd: end, ...base };
}

/** The subscription whose status the person sees: the newest one still going, else the newest of all. */
export function currentSubscription<T extends { status: string; created: number }>(subs: T[]): T | null {
  const sorted = [...subs].sort((a, b) => b.created - a.created);
  return sorted.find((s) => !["canceled", "incomplete_expired"].includes(s.status)) ?? sorted[0] ?? null;
}

/** Top-up minutes to take back for a refund: the refunded share of what was bought, never more than all of it. */
export function refundedSeconds(boughtSeconds: number, amount: number, refunded: number): number {
  if (amount <= 0 || refunded <= 0) return 0;
  return Math.round(boughtSeconds * Math.min(1, refunded / amount));
}
