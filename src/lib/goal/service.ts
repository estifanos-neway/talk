import "server-only";
import { getAppState, listPractice, logPractice, setAppState } from "../db";
import { DEFAULT_GOAL, dayKey, goalStatus, isGoalMinutes, isTimeZone, type GoalMinutes, type GoalStatus } from "./daily";

/** Where the daily goal's settings live (app_state). Exported for the reminder (thread V) and tests. */
export const GOAL_KEY = "daily_goal";
export const TIME_ZONE_KEY = "time_zone";
const CELEBRATED_KEY = "daily_goal_celebrated";

/** The learner's goal, or null when they haven't picked one yet (the picker shows once). */
export async function chosenGoal(userId: string): Promise<GoalMinutes | null> {
  const n = Number(await getAppState(userId, GOAL_KEY));
  return isGoalMinutes(n) ? n : null;
}

export async function setGoal(userId: string, minutes: number) {
  if (!isGoalMinutes(minutes)) throw new Error("Pick 5, 10, 15 or 20 minutes.");
  await setAppState(userId, GOAL_KEY, String(minutes));
}

/** The browser's time zone, so "today" ends at the learner's midnight. */
export async function timeZoneOf(userId: string): Promise<string> {
  const tz = await getAppState(userId, TIME_ZONE_KEY);
  return tz && isTimeZone(tz) ? tz : "UTC";
}

export async function setTimeZone(userId: string, tz: string) {
  if (isTimeZone(tz) && (await getAppState(userId, TIME_ZONE_KEY)) !== tz) await setAppState(userId, TIME_ZONE_KEY, tz);
}

export async function getGoalStatus(userId: string, now = new Date()): Promise<GoalStatus> {
  const [goal, tz, entries] = await Promise.all([chosenGoal(userId), timeZoneOf(userId), listPractice(userId, new Date(0))]);
  return goalStatus(entries, goal ?? DEFAULT_GOAL, tz, now);
}

/** Credits a finished lesson step with the minutes it's worth on the path. Counted once per step per day. */
export async function creditStep(userId: string, chapterId: string, stepIndex: number, minutes: number, now = new Date()) {
  const day = dayKey(now, await timeZoneOf(userId));
  await logPractice(userId, `step:${chapterId}:${stepIndex}:${day}`, minutes, "step");
}

/**
 * True the first time it's asked on a day the goal is met, so the "Today's goal, done" moment shows once a day:
 * at the end of the lesson that met it, or on Today when a recorded talk did.
 */
export async function takeGoalCelebration(userId: string, status: GoalStatus): Promise<boolean> {
  if (!status.met || (await getAppState(userId, CELEBRATED_KEY)) === status.day) return false;
  await setAppState(userId, CELEBRATED_KEY, status.day);
  return true;
}
