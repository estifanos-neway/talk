/**
 * When the daily reminder is due, and when it stays quiet. Pure, so it can be checked in tests;
 * ./service.ts reads the data and sends.
 *
 * - At most one a day, at the learner's own local time (their browser's time zone).
 * - None once today's goal is met.
 * - None on a rest day: once the goal has been met on 5 days this week (7 minus the 2 rest days in
 *   src/lib/goal/daily.ts), the rest of the week is rest and Talk leaves the learner alone.
 * - None in the first hours after signing up: they were just here (first-week check, 2026-12-26).
 * - Slower for someone who stays away (`stayingAway`): weekly after 7 in a row without opening Talk, none after 4 weekly ones.
 * - None while they can't practise because a limit stops them, and no email on a day another one went out
 *   (./service.ts looks those up).
 * - Late is worse than never: if the worker was down at the chosen time, a reminder more than two hours late is
 *   dropped for that day rather than arriving in the evening.
 */
import { REST_DAYS_PER_WEEK, addDays, dayKey, type GoalStatus } from "../goal/daily";

/** Times on offer in Settings: every half hour. */
export const TIME_STEP_MIN = 30;
/** Without a habit to go by, the reminder comes at 7 in the evening. */
export const DEFAULT_MINUTE = 19 * 60;
/** How late a reminder may still go out after its time (the worker checks every 5 minutes). */
export const LATE_LIMIT_MIN = 120;

export const isMinuteOfDay = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 24 * 60 && (n as number) % TIME_STEP_MIN === 0;

/** Minutes since local midnight at `now` in `timeZone` (UTC when the zone is unknown). */
export function localMinute(now: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return get("hour") * 60 + get("minute");
  } catch {
    return now.getUTCHours() * 60 + now.getUTCMinutes();
  }
}

/** The local day whose reminder is due now, or null: past its time, not too late, and not sent yet today. */
export function dueDay(r: { minuteOfDay: number; lastSentDay: string | null }, timeZone: string, now: Date): string | null {
  const day = dayKey(now, timeZone);
  if (r.lastSentDay === day) return null;
  const late = localMinute(now, timeZone) - r.minuteOfDay;
  return late >= 0 && late < LATE_LIMIT_MIN ? day : null;
}

/** Someone who made their account this recently isn't reminded that day. */
const NEW_FOR_MS = 3 * 3600_000;
export const justJoined = (since: Date, now: Date): boolean => now.getTime() - since.getTime() < NEW_FOR_MS;

/** Reminders in a row without a visit before they come once a week, and how many weekly ones follow before none do. */
export const DAILY_UNANSWERED = 7;
export const WEEKLY_UNANSWERED = 4;

/** The reminders sent since the learner last opened Talk: how many, and the local day of the last one. */
export interface Unanswered {
  count: number;
  lastDay: string;
}

/** As kept in app_state: "8 2026-12-04". Nothing (or something unreadable) means they have been here since the last one. */
export function parseUnanswered(value: string | null): Unanswered | null {
  const m = value?.match(/^(\d+) (\d{4}-\d{2}-\d{2})$/);
  return m ? { count: Number(m[1]), lastDay: m[2] } : null;
}

/** Whether to leave someone alone today because the reminders so far didn't bring them back. */
export function stayingAway(u: Unanswered | null, day: string): boolean {
  if (!u || u.count < DAILY_UNANSWERED) return false;
  return u.count >= DAILY_UNANSWERED + WEEKLY_UNANSWERED || day < addDays(u.lastDay, 7);
}

export type Quiet = "met" | "rest";

/** Why today's reminder stays unsent, or null when it should go out. */
export function quietReason(status: Pick<GoalStatus, "met" | "daysThisWeek">): Quiet | null {
  if (status.met) return "met";
  if (status.daysThisWeek >= 7 - REST_DAYS_PER_WEEK) return "rest";
  return null;
}

/**
 * "At the time you usually practise": the most common local half hour of past practice, rounded down. Practice
 * after 10 PM or before 6 AM isn't a time to be woken by Talk, so those hours don't count. Falls back to 7 PM.
 */
export function usualMinute(entries: { at: string }[], timeZone: string): number {
  const count = new Map<number, number>();
  for (const e of entries) {
    const m = localMinute(new Date(e.at), timeZone);
    if (m < 6 * 60 || m >= 22 * 60) continue;
    const slot = m - (m % TIME_STEP_MIN);
    count.set(slot, (count.get(slot) ?? 0) + 1);
  }
  let best = DEFAULT_MINUTE;
  let most = 0;
  for (const [slot, n] of count) if (n > most || (n === most && slot < best)) [best, most] = [slot, n];
  return best;
}
