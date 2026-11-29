import "server-only";
import { getAppState, setAppState } from "../db";
import { climb, newLevel, rung, type Climb } from "./climb";
import type { SessionRecord } from "../types";
import type { LevelCode } from "../levels";

const LEVEL_BEST_KEY = "level_best";
const CLIMB_BEST_KEY = "climb_best";

/**
 * The big reward: true once, on the first page view after the level rises above the best ever reached. The very first
 * level is stored quietly (finding your level isn't a level up).
 */
export async function takeNewLevel(userId: string, current: string | null): Promise<{ from: LevelCode; to: LevelCode } | null> {
  if (rung(current) < 0) return null;
  const best = await getAppState(userId, LEVEL_BEST_KEY);
  const up = newLevel(current, best);
  if (!best || up) await setAppState(userId, LEVEL_BEST_KEY, current!);
  return up;
}

/** Where to draw the climb on Progress, remembering the highest point shown so the dot never falls on screen. */
export async function getClimb(userId: string, sessions: SessionRecord[], current: string | null): Promise<Climb | null> {
  const done = sessions.filter((s) => s.status === "done" && s.report);
  const best = Number(await getAppState(userId, CLIMB_BEST_KEY));
  const c = climb(
    done.map((s) => s.report!.coach.estimatedLevel),
    current,
    Number.isFinite(best) && best > 0 ? best : null,
  );
  if (c && c.now !== best) await setAppState(userId, CLIMB_BEST_KEY, String(c.now));
  return c;
}
