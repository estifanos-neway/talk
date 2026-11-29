import type { Observation } from "./evidence";
import { speechMinutes } from "./model";
import type { Skill } from "./skills";

/**
 * Then and now for one skill, from real recordings only: the first few recordings that touched it against the latest
 * few. Pure, so it can be checked in tests. Returns null until there is enough to compare honestly (two recordings
 * and a few minutes of speech, on any days), so the progress page never claims a change it can't show.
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

/** Then and now need at least two recordings, and this many minutes of speech between them. */
export const MIN_TO_COMPARE = 2;
export const MIN_COMPARE_MINUTES = 2;

export function skillProgress(skill: Skill, observations: Observation[]): SkillProgress | null {
  const own = observations
    .filter((o) => o.skill === skill.id && o.source !== "chapter" && (skill.kind === "rate" ? (o.opportunities ?? 0) > 0 : o.score !== null))
    .sort((a, b) => a.at.localeCompare(b.at));
  const sessions = new Set(own.map((o) => o.sessionId)).size;
  if (sessions < MIN_TO_COMPARE || speechMinutes(own) < MIN_COMPARE_MINUTES) return null;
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

/** What's still missing before a skill can be compared: more recordings, and more minutes of speech. */
export function progressNeeds(skill: Skill, observations: Observation[]): { recordings: number; minutes: number } {
  const own = observations.filter((o) => o.skill === skill.id && o.source !== "chapter" && (skill.kind === "rate" ? (o.opportunities ?? 0) > 0 : o.score !== null));
  const sessions = new Set(own.map((o) => o.sessionId)).size;
  return { recordings: Math.max(0, MIN_TO_COMPARE - sessions), minutes: Math.max(0, Math.ceil(MIN_COMPARE_MINUTES - speechMinutes(own))) };
}

/** How well, 0-1, so higher is always better: slips are scaled against a clearly-a-problem level; scores out of 100. */
export function quality(skill: Pick<Skill, "kind" | "flagAt">, value: number): number {
  return skill.kind === "rate" ? Math.max(0, 1 - Math.min(1, value / (skill.flagAt * 2.5))) : Math.max(0, Math.min(1, value / 100));
}

/** Where "fine" starts on the same 0-1 scale. */
export const fineFrom = (skill: Pick<Skill, "kind" | "flagAt" | "clearAt">) => quality(skill, skill.clearAt);

/** One point per real recording, oldest first: how well the skill went in it (0-1). */
export function skillSeries(skill: Skill, observations: Observation[]): { at: string; value: number }[] {
  const bySession = new Map<string, Observation[]>();
  for (const o of observations)
    if (o.skill === skill.id && o.source !== "chapter" && (skill.kind === "rate" ? (o.opportunities ?? 0) > 0 : o.score !== null))
      bySession.set(o.sessionId, [...(bySession.get(o.sessionId) ?? []), o]);
  return [...bySession.values()]
    .map((xs) => {
      const at = xs[0].at;
      if (skill.kind === "rate") {
        const opp = xs.reduce((n, o) => n + (o.opportunities ?? 0), 0);
        return { at, value: quality(skill, opp ? xs.reduce((n, o) => n + (o.errors ?? 0), 0) / opp : 0) };
      }
      return { at, value: quality(skill, xs.reduce((n, o) => n + (o.score ?? 0), 0) / xs.length) };
    })
    .sort((a, b) => a.at.localeCompare(b.at));
}
