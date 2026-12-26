/**
 * The daily goal: minutes of practice a day, set by the learner from four choices (10 unless they pick another).
 * Lesson steps and talks they record count; meetings feed the path but don't fill the goal. Two days a week can be
 * missed without anything breaking: they're rest days. There is no streak to lose, only days met, which only go up.
 * Pure, so it can be checked in tests; src/lib/goal/service.ts reads the data.
 */

export const GOAL_CHOICES = [
  { minutes: 5, name: "Casual" },
  { minutes: 10, name: "Regular" },
  { minutes: 15, name: "Serious" },
  { minutes: 20, name: "Intense" },
] as const;
export type GoalMinutes = (typeof GOAL_CHOICES)[number]["minutes"];
export const DEFAULT_GOAL: GoalMinutes = 10;
/** Missed days a week that count as rest, so a busy day never undoes the week. */
export const REST_DAYS_PER_WEEK = 2;

export const isGoalMinutes = (n: unknown): n is GoalMinutes => GOAL_CHOICES.some((c) => c.minutes === n);

/** The calendar day (YYYY-MM-DD) of a moment in the learner's time zone. An unknown zone falls back to UTC. */
export function dayKey(at: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

export const isTimeZone = (tz: unknown): tz is string => {
  if (typeof tz !== "string" || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

const toUtc = (key: string) => new Date(`${key}T00:00:00Z`);
export const addDays = (key: string, n: number) => new Date(toUtc(key).getTime() + n * 86_400_000).toISOString().slice(0, 10);
/** Monday = 0 ... Sunday = 6. */
const weekday = (key: string) => (toUtc(key).getUTCDay() + 6) % 7;
const weekStart = (key: string) => addDays(key, -weekday(key));

export interface GoalStatus {
  goal: GoalMinutes;
  day: string;
  /** Minutes practised today, rounded for display (never shows the goal as reached before it is). */
  today: number;
  met: boolean;
  /** Whole minutes still to go today (0 once met). */
  left: number;
  /** Days this week (Monday to today) the goal was met. */
  daysThisWeek: number;
  /** Missed days this week before today that counted as rest (at most REST_DAYS_PER_WEEK). */
  restDaysUsed: number;
  /** Nothing was practised yesterday and it counted as a rest day: Today says so quietly instead of anything turning red. */
  yesterdayRest: boolean;
  /** Every day the goal was ever met. Only goes up. */
  goalDays: number;
}

export function goalStatus(entries: { at: string; minutes: number }[], goal: GoalMinutes, timeZone: string, now = new Date()): GoalStatus {
  const perDay = new Map<string, number>();
  for (const e of entries) {
    const k = dayKey(new Date(e.at), timeZone);
    perDay.set(k, (perDay.get(k) ?? 0) + e.minutes);
  }
  const reached = (k: string) => (perDay.get(k) ?? 0) >= goal - 1e-6;
  const day = dayKey(now, timeZone);
  const first = [...perDay.keys()].sort()[0] ?? day;

  /** Days in `key`'s week, from the learner's first day, up to and including `key`, that were missed. */
  const missedThrough = (key: string) => {
    let n = 0;
    for (let k = weekStart(key); k <= key; k = addDays(k, 1)) if (k >= first && !reached(k)) n++;
    return n;
  };

  const sum = perDay.get(day) ?? 0;
  const met = reached(day);
  const yesterday = addDays(day, -1);
  let daysThisWeek = 0;
  for (let k = weekStart(day); k <= day; k = addDays(k, 1)) if (reached(k)) daysThisWeek++;
  const missedBefore = weekday(day) === 0 ? 0 : missedThrough(yesterday);

  return {
    goal,
    day,
    today: met ? Math.round(sum) : Math.min(goal - 1, Math.floor(sum)),
    met,
    left: met ? 0 : Math.max(1, Math.ceil(goal - sum)),
    daysThisWeek,
    restDaysUsed: Math.min(REST_DAYS_PER_WEEK, missedBefore),
    yesterdayRest: first < yesterday && !perDay.get(yesterday) && missedThrough(yesterday) <= REST_DAYS_PER_WEEK,
    goalDays: [...perDay.keys()].filter(reached).length,
  };
}
