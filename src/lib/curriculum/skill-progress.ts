import type { Observation } from "./evidence";
import type { Skill } from "./skills";

/**
 * Then and now for one skill, from real recordings only: the first few recordings that touched it against the latest
 * few. Pure, so it can be checked in tests. Returns null until there is enough to compare honestly (at least four
 * recordings, spread over at least three days), so the progress page never claims a change it can't show.
 */
export interface SkillProgress {
  /** rate skills: share of slips (0-1, lower is better). score skills: 0-100 (higher is better). */
  then: number;
  now: number;
  direction: "better" | "steady" | "worse";
  thenAt: string;
  nowAt: string;
  recordings: number;
}

const DAY_MS = 86_400_000;
export const MIN_TO_COMPARE = 4;
const MIN_SPAN_DAYS = 3;

export function skillProgress(skill: Skill, observations: Observation[]): SkillProgress | null {
  const own = observations
    .filter((o) => o.skill === skill.id && o.source !== "chapter" && (skill.kind === "rate" ? (o.opportunities ?? 0) > 0 : o.score !== null))
    .sort((a, b) => a.at.localeCompare(b.at));
  const sessions = new Set(own.map((o) => o.sessionId)).size;
  if (sessions < MIN_TO_COMPARE) return null;
  if ((new Date(own.at(-1)!.at).getTime() - new Date(own[0].at).getTime()) / DAY_MS < MIN_SPAN_DAYS) return null;
  const k = Math.min(3, Math.floor(own.length / 2));
  const first = own.slice(0, k);
  const last = own.slice(-k);
  const value = (xs: Observation[]) => {
    if (skill.kind === "rate") {
      const opp = xs.reduce((n, o) => n + (o.opportunities ?? 0) * o.weight, 0);
      return opp ? xs.reduce((n, o) => n + (o.errors ?? 0) * o.weight, 0) / opp : 0;
    }
    const w = xs.reduce((n, o) => n + o.weight, 0);
    return w ? xs.reduce((n, o) => n + (o.score ?? 0) * o.weight, 0) / w : 0;
  };
  const then = value(first);
  const now = value(last);
  // A change counts only when it's bigger than normal day-to-day noise.
  const gain = skill.kind === "rate" ? then - now : now - then;
  const margin = skill.kind === "rate" ? Math.max(skill.clearAt * 0.5, then * 0.25) : 5;
  const direction = gain > margin ? "better" : gain < -margin ? "worse" : "steady";
  return { then, now, direction, thenAt: first[0].at, nowAt: last.at(-1)!.at, recordings: sessions };
}

/** What's still missing before a skill can be compared: more recordings, and more days between the first and last. */
export function progressNeeds(skill: Skill, observations: Observation[]): { recordings: number; days: number } {
  const own = observations
    .filter((o) => o.skill === skill.id && o.source !== "chapter" && (skill.kind === "rate" ? (o.opportunities ?? 0) > 0 : o.score !== null))
    .sort((a, b) => a.at.localeCompare(b.at));
  const sessions = new Set(own.map((o) => o.sessionId)).size;
  const span = own.length ? (new Date(own.at(-1)!.at).getTime() - new Date(own[0].at).getTime()) / DAY_MS : 0;
  return { recordings: Math.max(0, MIN_TO_COMPARE - sessions), days: Math.max(0, Math.ceil(MIN_SPAN_DAYS - span)) };
}
