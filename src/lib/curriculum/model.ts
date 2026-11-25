import type { EvidenceExample, Observation } from "./evidence";
import { SKILL_LIST, type Axis, type Skill } from "./skills";

/**
 * The learner model: for each skill, a running estimate built from every recording, where older evidence fades
 * (half-life of three weeks), short or read-aloud recordings count for less, and a confidence range shows how sure
 * we are. A skill is flagged as an issue only when the evidence is clearly over the line, and cleared only when it
 * is clearly under a lower line, so issues don't flip on and off after each recording.
 *
 * Pure: (observations, preferences, now) -> states. Replaying all evidence is cheap, so nothing is stored.
 */

export const HALF_LIFE_DAYS = 21;
/** How many opportunities the starting assumption is worth. A few recordings override it. */
const PRIOR_STRENGTH = 5;
/** No single recording may contribute more than this share of a skill's evidence. */
const MAX_SHARE_PER_RECORDING = 0.3;
/** Width of the confidence range: 90%. */
const Z = 1.645;
/**
 * Minutes of real speech (across any number of recordings, on any days) before Talk calls anything an issue. A couple
 * of short recordings is enough; the confidence range and each skill's minimum evidence do the rest.
 */
export const MIN_MINUTES = 3;
/** A recording whose length isn't known counts as one minute. */
const DEFAULT_SECONDS = 60;

/** Minutes of real speech in these observations: each recording counted once. */
export function speechMinutes(obs: Observation[]): number {
  const bySession = new Map<string, number>();
  for (const o of obs) if (o.source !== "chapter") bySession.set(o.sessionId, o.seconds ?? DEFAULT_SECONDS);
  return [...bySession.values()].reduce((n, s) => n + s, 0) / 60;
}

export type SkillStatus =
  | "unmeasured" // no analyser covers it yet
  | "no_evidence" // never came up
  | "too_early" // came up, but not enough to judge
  | "issue" // clearly a problem
  | "watch" // leaning towards a problem, not certain yet
  | "fine";

export type Trend = "better" | "worse" | "steady" | null;

export interface Preferences {
  /** Areas the user chose to focus on. Their skills get extra weight; nothing else is removed. */
  focus: Axis[];
  /** What the user wants to get better at, in their own words, with the skills and situations it involves. */
  goals: Goal[];
  /** Sounds the user marked "that's just my accent, and that's fine". */
  accentOk: string[];
  /** Sounds the user listened to and chose to be coached on (decided, unlike sounds not looked at yet). */
  accentCoach?: string[];
}

/**
 * A goal in the user's own words ("pitch to investors"), turned into extra weight on the skills it relies on and the
 * situations to practise in. The user confirms or edits both.
 */
export interface Goal {
  id: string;
  text: string;
  /** Skill id -> how much this goal relies on it: 1 somewhat, 2 a lot, 3 essential. */
  skills: Record<string, 1 | 2 | 3>;
  /** Situations the goal involves, used to set exercises and prompts in the user's world. */
  situations: string[];
  /** Who set it: the user, or Talk from what it heard (a suggestion the user can remove). */
  by?: "you" | "talk";
}

export const NO_PREFERENCES: Preferences = { focus: [], goals: [], accentOk: [] };

export interface SkillState {
  skill: Skill;
  status: SkillStatus;
  /** rate: estimated share of mistakes (0-1). score: estimated 0-100. Null without evidence. */
  estimate: number | null;
  low: number | null;
  high: number | null;
  /** Raw totals behind the estimate. */
  recordings: number;
  days: number;
  opportunities: number;
  errors: number;
  /** Share of the last five recordings where this was a problem. */
  persistence: number;
  trend: Trend;
  /** How strongly the default path should work on this (0 when it isn't an issue). */
  priority: number;
  /** The same, without the user's focus and goals, so the top default issue always keeps a place. */
  defaultPriority: number;
  /** The clearest examples from the user's own recordings, newest first. */
  examples: (EvidenceExample & { sessionId: string; at: string })[];
  /** When it last came up. */
  lastSeen: string | null;
}

export interface LearnerModel {
  states: SkillState[];
  /** The issues to show and work on, most important first (at most three). */
  topIssues: SkillState[];
  recordings: number;
}

export function buildModel(observations: Observation[], prefs: Preferences = NO_PREFERENCES, now = new Date()): LearnerModel {
  const bySkill = new Map<string, Observation[]>();
  for (const o of observations) bySkill.set(o.skill, [...(bySkill.get(o.skill) ?? []), o]);
  const states = SKILL_LIST.map((s) => skillState(s, (bySkill.get(s.id) ?? []).sort((a, b) => a.at.localeCompare(b.at)), prefs, now));
  return { states, topIssues: pickTopIssues(states), recordings: new Set(real(observations).map((o) => o.sessionId)).size };
}

/**
 * Evidence from real recordings only. Kept chapter tries move the estimates (as weaker evidence), but they never count
 * as recordings: they can't flag or clear an issue on their own, refresh the path, or show up as "in 3 of your last 5
 * recordings".
 */
const real = (obs: Observation[]) => obs.filter((o) => o.source !== "chapter");

/** The three highest-priority issues, keeping one place for the top default issue when the user has a focus. */
export function pickTopIssues(states: SkillState[], count = 3): SkillState[] {
  const issues = states.filter((s) => s.status === "issue");
  const byPriority = [...issues].sort((a, b) => b.priority - a.priority);
  const top = byPriority.slice(0, count);
  const topDefault = [...issues].sort((a, b) => b.defaultPriority - a.defaultPriority)[0];
  if (topDefault && !top.includes(topDefault)) top[top.length - 1] = topDefault;
  return top.sort((a, b) => b.priority - a.priority);
}

const DAY_MS = 86_400_000;
const decay = (days: number, halfLife: number) => Math.pow(0.5, Math.max(0, days) / halfLife);
const daysBetween = (a: string, b: Date | string) => (new Date(b).getTime() - new Date(a).getTime()) / DAY_MS;

/** Where we start before seeing any evidence: halfway between the two thresholds. */
const priorFor = (s: Skill) => (s.flagAt + s.clearAt) / 2;

interface Estimate {
  estimate: number;
  low: number;
  high: number;
  evidence: number;
}

/** rate skills: decayed counts of mistakes and non-mistakes (a Beta distribution), on top of a weak prior. */
function rateEstimate(s: Skill, obs: Observation[], now: Date, halfLife: number): Estimate {
  let bad = 0;
  let good = 0;
  let last: string | null = null;
  for (const o of obs) {
    if (last) {
      const k = decay(daysBetween(last, o.at), halfLife);
      bad *= k;
      good *= k;
    }
    last = o.at;
    let n = (o.opportunities ?? 0) * o.weight;
    const total = bad + good;
    if (total > 0) n = Math.min(n, Math.max((total * MAX_SHARE_PER_RECORDING) / (1 - MAX_SHARE_PER_RECORDING), PRIOR_STRENGTH * 2));
    const share = o.opportunities ? (o.errors ?? 0) / o.opportunities : 0;
    bad += n * share;
    good += n * (1 - share);
  }
  if (last) {
    const k = decay(daysBetween(last, now), halfLife);
    bad *= k;
    good *= k;
  }
  const p0 = priorFor(s);
  const a = bad + PRIOR_STRENGTH * p0;
  const b = good + PRIOR_STRENGTH * (1 - p0);
  const mean = a / (a + b);
  const sd = Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1)));
  return { estimate: mean, low: Math.max(0, mean - Z * sd), high: Math.min(1, mean + Z * sd), evidence: bad + good };
}

/** score skills: a decayed, weighted average with its spread, on top of a weak prior. */
function scoreEstimate(s: Skill, obs: Observation[], now: Date, halfLife: number): Estimate {
  const prior = priorFor(s);
  const PRIOR_W = 0.5;
  const PRIOR_SD = 15; // typical spread of one recording's score
  let w = PRIOR_W;
  let sum = prior * PRIOR_W;
  let sumSq = (prior * prior + PRIOR_SD * PRIOR_SD) * PRIOR_W;
  let evidence = 0;
  for (const o of obs) {
    const k = decay(daysBetween(o.at, now), halfLife) * o.weight;
    const v = o.score ?? 0;
    w += k;
    sum += v * k;
    sumSq += v * v * k;
    evidence += k;
  }
  const mean = sum / w;
  const variance = Math.max(sumSq / w - mean * mean, 25);
  const se = Math.sqrt(variance / w);
  return { estimate: mean, low: Math.max(0, mean - Z * se), high: Math.min(100, mean + Z * se), evidence };
}

/** Is a single recording's evidence a problem on its own? (Used for persistence.) */
function isBad(s: Skill, o: Observation): boolean {
  if (s.kind === "score") return (o.score ?? 100) < s.flagAt;
  return o.opportunities ? (o.errors ?? 0) / o.opportunities > s.flagAt : false;
}

/** 0-1: how far over the line it is. */
function severity(s: Skill, estimate: number): number {
  if (s.kind === "score") return clamp((s.clearAt - estimate) / s.clearAt / 0.4, 0, 1);
  return clamp(estimate / (s.flagAt * 2.5), 0, 1);
}

const IMPACT_WEIGHT = { 1: 0.4, 2: 1, 3: 1.6 } as const;
const FOCUS_BOOST = 2;
/** Extra weight for skills a goal relies on: somewhat, a lot, essential. */
const GOAL_BOOST = { 1: 1.25, 2: 1.6, 3: 2 } as const;
const ACCENT_OK_DAMPING = 0.15;

function skillState(s: Skill, obs: Observation[], prefs: Preferences, now: Date): SkillState {
  const fromRecordings = real(obs);
  const recordings = new Set(fromRecordings.map((o) => o.sessionId)).size;
  const days = new Set(fromRecordings.map((o) => o.at.slice(0, 10))).size;
  const opportunities = fromRecordings.reduce((n, o) => n + (o.opportunities ?? 0), 0);
  const errors = fromRecordings.reduce((n, o) => n + (o.errors ?? 0), 0);
  const recent = fromRecordings.slice(-5);
  const persistence = recent.length ? recent.filter((o) => isBad(s, o)).length / recent.length : 0;
  // Examples from real recordings first (they have the user's voice); slips caught in kept chapter answers after them.
  const examples = [...fromRecordings.slice().reverse(), ...obs.filter((o) => o.source === "chapter").reverse()]
    .flatMap((o) => o.examples.map((e) => ({ ...e, sessionId: o.sessionId, at: o.at })))
    .slice(0, 6);
  const base = { skill: s, recordings, days, opportunities, errors, persistence, examples, lastSeen: obs.at(-1)?.at ?? null };

  if (!s.measured) return { ...base, status: "unmeasured", estimate: null, low: null, high: null, trend: null, priority: 0, defaultPriority: 0 };
  if (!fromRecordings.length) return { ...base, status: "no_evidence", estimate: null, low: null, high: null, trend: null, priority: 0, defaultPriority: 0 };

  const estimateWith = s.kind === "rate" ? rateEstimate : scoreEstimate;
  const long = estimateWith(s, obs, now, HALF_LIFE_DAYS);
  const status = statusOverTime(s, obs, now, estimateWith);
  const trend = trendFor(s, fromRecordings, long);

  let defaultPriority = 0;
  if (status === "issue" || status === "watch") {
    const confidence = clamp(s.kind === "rate" ? opportunities / (s.minEvidence * 3) : recordings / (s.minEvidence * 2), 0.3, 1);
    defaultPriority = IMPACT_WEIGHT[s.impact] * severity(s, long.estimate) * confidence * (0.5 + 0.5 * persistence);
    if (status === "watch") defaultPriority *= 0.5;
  }
  if (s.phonemes?.some((p) => prefs.accentOk.includes(p)) || prefs.accentOk.includes(s.id)) defaultPriority *= ACCENT_OK_DAMPING;
  let priority = defaultPriority;
  if (prefs.focus.includes(s.axis)) priority *= FOCUS_BOOST;
  const goalWeight = Math.max(0, ...prefs.goals.map((g) => g.skills[s.id] ?? 0)) as 0 | 1 | 2 | 3;
  if (goalWeight) priority *= GOAL_BOOST[goalWeight];
  // A goal the user (or Talk, for them) chose doesn't wait for the usual proof: a skill it claims gets a chapter as
  // soon as real slips show up in 2+ recordings, ranked below confirmed issues.
  const slipRecordings = new Set(fromRecordings.filter((o) => isBad(s, o) || (o.errors ?? 0) > 0).map((o) => o.sessionId)).size;
  if (goalWeight && status === "too_early" && slipRecordings >= 2) priority = IMPACT_WEIGHT[s.impact] * 0.25 * GOAL_BOOST[goalWeight];

  return { ...base, status, estimate: round(long.estimate), low: round(long.low), high: round(long.high), trend, priority: round(priority), defaultPriority: round(defaultPriority) };
}

/**
 * Replays the evidence in order so the status has memory: once flagged, a skill stays an issue until it is clearly
 * fine (estimate under the lower line and its range under the flag line), and vice versa.
 */
function statusOverTime(
  s: Skill,
  obs: Observation[],
  now: Date,
  estimateWith: (s: Skill, obs: Observation[], now: Date, halfLife: number) => Estimate,
): SkillStatus {
  let status: SkillStatus = "too_early";
  for (let i = 0; i < obs.length; i++) {
    const seen = obs.slice(0, i + 1);
    const at = i === obs.length - 1 ? now : new Date(obs[i].at);
    const e = estimateWith(s, seen, at, HALF_LIFE_DAYS);
    const seenReal = real(seen);
    const recordings = new Set(seenReal.map((o) => o.sessionId)).size;
    const evidence = s.kind === "rate" ? seenReal.reduce((n, o) => n + (o.opportunities ?? 0), 0) : recordings;
    const enough = speechMinutes(seenReal) >= MIN_MINUTES && evidence >= s.minEvidence;
    const clearlyBad = s.kind === "rate" ? e.low > s.flagAt : e.high < s.flagAt;
    // Fine = under the lower line, and clearly under the flag line. (Requiring the whole range under the lower line
    // would take months of evidence for rare mistakes like grammar slips.)
    const clearlyFine = s.kind === "rate" ? e.estimate < s.clearAt && e.high < s.flagAt : e.estimate > s.clearAt && e.low > s.flagAt;
    const leaningBad = s.kind === "rate" ? e.estimate > s.flagAt : e.estimate < s.flagAt;
    if (!enough) status = status === "issue" ? "issue" : "too_early";
    else if (status === "issue") status = clearlyFine ? "fine" : "issue";
    else if (clearlyBad) status = "issue";
    else if (clearlyFine) status = "fine";
    else status = leaningBad ? "watch" : "fine";
  }
  return status;
}

/** Compares the last three recordings with the long-run estimate. Needs at least four recordings. */
function trendFor(s: Skill, obs: Observation[], long: Estimate): Trend {
  if (new Set(obs.map((o) => o.sessionId)).size < 4) return null;
  const last = obs.slice(-3);
  const w = last.reduce((n, o) => n + o.weight * (s.kind === "rate" ? (o.opportunities ?? 0) : 1), 0);
  if (!w) return null;
  const recent =
    s.kind === "rate"
      ? last.reduce((n, o) => n + o.weight * (o.errors ?? 0), 0) / w
      : last.reduce((n, o) => n + o.weight * (o.score ?? 0), 0) / w;
  const gap = s.kind === "rate" ? long.estimate - recent : recent - long.estimate; // positive = better
  const margin = s.kind === "rate" ? Math.max(s.clearAt * 0.5, long.estimate * 0.3) : 5;
  if (gap > margin) return "better";
  if (gap < -margin) return "worse";
  return "steady";
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round = (v: number) => Math.round(v * 10000) / 10000;

/**
 * How far the user is from the first issues: Talk needs MIN_MINUTES of real speech, from any number of recordings on
 * any days. Chapter tries don't count.
 */
export function issueReadiness(observations: Observation[]): { recordings: number; minutes: number; moreMinutes: number } {
  const own = real(observations);
  const minutes = speechMinutes(own);
  return { recordings: new Set(own.map((o) => o.sessionId)).size, minutes, moreMinutes: Math.max(0, Math.ceil(MIN_MINUTES - minutes)) };
}
