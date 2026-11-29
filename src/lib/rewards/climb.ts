import type { LevelCode } from "../levels";

/**
 * Your climb on the level ladder, for the Progress page: where you started, and where you are now, part of the way
 * between levels so progress shows long before the next level. Pure, so it can be checked in tests.
 */

/** Bottom to top: A1 = 0 ... C2 = 5. */
export const LADDER: LevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
export const rung = (code: string | null | undefined) => (code ? LADDER.indexOf(code as LevelCode) : -1);

/** The dot never sits on the next level's line: reaching that is the new-level moment. */
const MAX_SHARE = 0.8;
/** Recent talks the part-way share is smoothed over. */
const RECENT = 5;

export interface Climb {
  /** Where you started, on the same 0-5 scale. */
  start: number;
  /** Where you are now: your level's rung plus how far towards the next. */
  now: number;
}

/**
 * `levels` are the level estimates of finished recordings, newest first (the same estimate that sets your level).
 * `current` is the level shown as your title. `best` is the highest `now` shown before, so the dot never moves down
 * on screen while you stay on the same level.
 */
export function climb(levels: (string | null)[], current: string | null, best: number | null): Climb | null {
  const cur = rung(current);
  const known = levels.map(rung).filter((r) => r >= 0);
  if (cur < 0 || !known.length) return null;
  const recent = known.slice(0, RECENT);
  const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
  let now = cur + Math.max(0, Math.min(MAX_SHARE, mean - cur));
  if (best !== null && Math.floor(best) === cur && best > now) now = Math.min(cur + MAX_SHARE, best);
  const start = Math.min(known.at(-1)!, now);
  return { start, now: Math.round(now * 100) / 100 };
}

/** A new level is celebrated only above the best level ever reached, so a dip and a return don't repeat it. */
export function newLevel(current: string | null, best: string | null): { from: LevelCode; to: LevelCode } | null {
  const cur = rung(current);
  const was = rung(best);
  if (cur < 0 || was < 0 || cur <= was) return null;
  return { from: LADDER[was], to: LADDER[cur] };
}
