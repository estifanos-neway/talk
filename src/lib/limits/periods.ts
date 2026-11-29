import { PLAN_SECONDS } from "./config";

/**
 * Which allowance applies right now. Pure, so it can be tested without a database.
 *
 * - Pro: Stripe's billing period, while it lasts.
 * - Free: monthly periods counted from the day the account was made. The first gives 60 minutes, later ones 15.
 *   When a Pro period ended inside the current free month, the free month counts from that end, so minutes used
 *   while on Pro don't eat the free ones.
 */

export type PlanName = "guest" | "free" | "pro" | "unlimited";

export interface PlanRow {
  plan: string;
  periodStart: Date | null;
  periodEnd: Date | null;
}

export interface Allowance {
  plan: PlanName;
  /** The period the plan's minutes belong to. Guests: from the start, never renewed. */
  start: Date;
  /** When fresh minutes arrive (null: never, or no limit). */
  renews: Date | null;
  seconds: number;
  firstMonth: boolean;
}

export function isProActive(row: PlanRow | null, now: Date): boolean {
  return !!row && row.plan === "pro" && !!row.periodEnd && row.periodEnd > now && (!row.periodStart || row.periodStart <= now);
}

export function allowanceFor(user: { createdAt: Date; isAnonymous: boolean; unlimited?: boolean }, row: PlanRow | null, now: Date): Allowance {
  if (user.unlimited) return { plan: "unlimited", start: user.createdAt, renews: null, seconds: Infinity, firstMonth: false };
  if (isProActive(row, now)) return { plan: "pro", start: row!.periodStart ?? user.createdAt, renews: row!.periodEnd, seconds: PLAN_SECONDS.pro, firstMonth: false };
  if (user.isAnonymous) return { plan: "guest", start: new Date(0), renews: null, seconds: PLAN_SECONDS.guest, firstMonth: false };

  const k = monthsSince(user.createdAt, now);
  let start = addMonths(user.createdAt, k);
  const renews = addMonths(user.createdAt, k + 1);
  if (row?.periodEnd && row.periodEnd > start && row.periodEnd <= now) start = row.periodEnd;
  return { plan: "free", start, renews, seconds: k === 0 ? PLAN_SECONDS.freeFirstMonth : PLAN_SECONDS.freeMonthly, firstMonth: k === 0 };
}

/** The date `n` months after `d`, on the same day of the month (or the month's last day when it's shorter). UTC. */
export function addMonths(d: Date, n: number): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
}

/** Whole months from `from` to `now` (0 in the first month). */
export function monthsSince(from: Date, now: Date): number {
  if (now <= from) return 0;
  let k = (now.getUTCFullYear() - from.getUTCFullYear()) * 12 + (now.getUTCMonth() - from.getUTCMonth());
  while (k > 0 && addMonths(from, k) > now) k--;
  while (addMonths(from, k + 1) <= now) k++;
  return k;
}

/** Start of the UTC day, and the month key for provider limits. */
export const dayStart = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
export const monthStart = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
export const dayKey = (now: Date) => now.toISOString().slice(0, 10);
export const monthKey = (now: Date) => now.toISOString().slice(0, 7);
