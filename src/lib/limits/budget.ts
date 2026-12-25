import { addMonths, monthStart } from "./periods";
import type { Credit } from "./config";

/**
 * Two early looks at money, both pure sums over the spending ledger: will this month stay inside the owner's budget,
 * and how long will OpenAI's prepaid credit last? They only warn (./alerts.ts); nothing is stopped by them.
 */

const DAY_MS = 86_400_000;
/** The recent pace is the average over this many days, so one long meeting doesn't look like a trend. */
export const PACE_DAYS = 7;
/** "On course to pass" needs this share of the budget spent first, so a busy first day of the month warns nobody. */
const PACE_FROM = 0.2;
/** OpenAI's credit is low when it lasts this many days or fewer, or is under this many dollars. */
const CREDIT_DAYS = 7;
const CREDIT_MIN_USD = 1;

export const paceStart = (now: Date) => new Date(now.getTime() - PACE_DAYS * DAY_MS);

export interface BudgetView {
  /** Most serious first: the budget is spent, 80% of it is, or the recent pace would pass it. Null: fine. */
  level: "100" | "80" | "pace" | null;
  /** The month's likely total if the last days' pace goes on. */
  projected: number;
}

export function budgetView(now: Date, budget: number, monthSpent: number, recentSpent: number): BudgetView {
  const daysLeft = (addMonths(monthStart(now), 1).getTime() - now.getTime()) / DAY_MS;
  const projected = monthSpent + (recentSpent / PACE_DAYS) * daysLeft;
  if (budget <= 0) return { level: null, projected };
  if (monthSpent >= budget) return { level: "100", projected };
  if (monthSpent >= budget * 0.8) return { level: "80", projected };
  return { level: monthSpent >= budget * PACE_FROM && projected > budget ? "pace" : null, projected };
}

export interface CreditView {
  low: boolean;
  /** Estimated dollars left, never below 0. */
  left: number;
  /** Estimated whole days it lasts (null: nothing is using it). */
  days: number | null;
}

/**
 * OpenAI has no way to ask for the balance, so it's estimated: the balance a person last read, less Talk's own
 * spending since, less what other projects on the account use a day.
 */
export function creditView(now: Date, credit: Credit, spentSince: number, recentSpent: number, otherDaily: number): CreditView {
  const age = Math.max(0, (now.getTime() - credit.since.getTime()) / DAY_MS);
  const left = Math.max(0, credit.usd - spentSince - otherDaily * age);
  const perDay = recentSpent / PACE_DAYS + otherDaily;
  return { low: left <= Math.max(CREDIT_MIN_USD, perDay * CREDIT_DAYS), left, days: perDay > 0 ? Math.floor(left / perDay) : null };
}
