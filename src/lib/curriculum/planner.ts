import type { Observation } from "./evidence";
import { speechMinutes, type LearnerModel, type SkillState } from "./model";
import { SKILLS_BY_ID, type Axis, type Skill } from "./skills";
import { changedPart } from "./text";

/**
 * The planner: turns the learner model into a path of chapters, one skill each, made of short steps.
 *
 * Pure: (model, previous plan, progress, what triggered it) -> plan. Rules:
 * - The path refreshes after every REPLAN_AFTER new recordings, or when the user asks by adding a recording. People
 *   who meet daily and weekly are treated alike.
 * - The chapter in progress never changes under the user. The next chapter is only swapped when a new issue clearly
 *   outranks it. Later chapters are a soft "coming up" list.
 * - A skill whose prerequisite is also a problem waits for it (e.g. word order before questions).
 * - Each plan keeps a one-line reason for what changed.
 */

/** Every new recording refreshes the path: feedback should never wait for a batch of recordings. */
export const REPLAN_AFTER = 1;
/** Chapters visible ahead: the current one, the next, and a few coming up. */
const CHAPTERS_AHEAD = 4;
/** A new issue must outrank the planned next chapter by this factor to replace it. */
const SWAP_MARGIN = 1.5;
/*
 * Timing is counted in minutes of the user's real speech (recordings, not chapter tries), never in calendar days:
 * someone who records a lot moves fast, someone who records rarely isn't rushed. (Owner decision, 2026-11-25.)
 */
/** A current chapter left untouched while the user recorded this much new speech is set aside, so the path doesn't stall. */
const ABANDON_AFTER_MINUTES = 30;
/** After a chapter is finished, its skill stays off the path until this much new speech shows whether it stuck. */
const REST_MINUTES = 10;
/** When the user moved on with a score below the bar, the skill rests only briefly before coming back. */
export const KEPT_REST_MINUTES = 3;
/** Short reviews after a chapter is finished: minutes of new speech after the chapter, then after each review. */
export const REVIEW_AFTER_MINUTES = [5, 15, 40];
/** Mastered: this many minutes of clean real speech after the chapter, from at least this many recordings. */
const GRADUATE_MINUTES = 15;
const GRADUATE_RECORDINGS = 2;

export type StepKind =
  | "hear" // listen to your own moment, and how it can sound
  | "spot" // find what went wrong (before being told)
  | "fix" // choose or make the change yourself
  | "say" // say it again, scored
  | "retell" // say the same thing again, shorter each time (fluency)
  | "transfer" // use it unscripted, on a new prompt about your work
  | "checkpoint"; // a short scored check that closes the chapter

export interface StepPlan {
  kind: StepKind;
  /** Short title shown on the path, e.g. "Hear the difference". */
  title: string;
}

export type ChapterState = "current" | "next" | "upcoming" | "done" | "set_aside";

export interface Chapter {
  /** Stable id: skill + the plan version it was created in. */
  id: string;
  skill: string;
  /** Title on the path: what the user will do (from the skill), e.g. "Answer first, then explain". */
  title: string;
  /** One short line from the user's own speech, e.g. "“users was” → “users were”" or "187 words a minute". */
  line: string;
  state: ChapterState;
  /** Why this chapter is here, in plain words. */
  reason: string;
  steps: StepPlan[];
  /** Review chapters revisit a skill that was already worked on: fewer steps. */
  review: boolean;
  createdAt: string;
  finishedAt?: string;
  /** How it ended: the last check passed, or the user kept a score below the bar and moved on. */
  outcome?: "passed" | "kept";
}

export interface Plan {
  version: number;
  createdAt: string;
  /** How many recordings the model had seen when this plan was made. */
  recordings: number;
  /** One line on what changed since the previous plan. */
  reason: string;
  chapters: Chapter[];
  /** Skills mastered: worked on, then clean in real recordings for a while. */
  graduated: string[];
}

export interface ChapterProgress {
  /** Steps finished, by index. */
  done: number[];
  /** When the user last did a step in it. */
  lastActivity: string | null;
  checkpointPassed: boolean;
  /** The user kept a last-check score below the bar and moved on. The chapter ends, and comes back sooner. */
  checkpointKept?: boolean;
}

export type ReplanTrigger = "first" | "recordings" | "user" | "preferences" | "chapter_done";

/** Whether the path should be rebuilt now. */
export function replanTrigger(
  plan: Plan | null,
  model: LearnerModel,
  progress: Record<string, ChapterProgress>,
  userAsked: boolean | "preferences" = false,
): ReplanTrigger | null {
  if (!plan) return model.recordings > 0 ? "first" : null;
  const current = plan.chapters.find((c) => c.state === "current");
  if (current && (progress[current.id]?.checkpointPassed || progress[current.id]?.checkpointKept)) return "chapter_done";
  if (!current && plan.chapters.some((c) => c.state === "next")) return "chapter_done";
  if (userAsked === "preferences") return "preferences";
  if (userAsked) return "user";
  if (model.recordings - plan.recordings >= REPLAN_AFTER) return "recordings";
  // An empty path (not enough evidence yet) checks again after every new recording.
  if (!plan.chapters.some((c) => c.state === "current" || c.state === "next") && model.recordings > plan.recordings) return "recordings";
  return null;
}

export function buildPlan(
  model: LearnerModel,
  previous: Plan | null,
  progress: Record<string, ChapterProgress>,
  trigger: ReplanTrigger,
  now = new Date(),
  observations: Observation[] = [],
): Plan {
  const version = (previous?.version ?? 0) + 1;
  const at = now.toISOString();
  const stateOf = new Map(model.states.map((s) => [s.skill.id, s]));
  const candidates = rankCandidates(model);

  const kept: Chapter[] = [];
  const reasons: string[] = [];

  // Finished and set-aside chapters stay in the history.
  for (const c of previous?.chapters ?? []) if (c.state === "done" || c.state === "set_aside") kept.push(c);

  // The current chapter: keep it unless it's finished or abandoned.
  const prevCurrent = previous?.chapters.find((c) => c.state === "current");
  let current: Chapter | null = null;
  if (prevCurrent) {
    const p = progress[prevCurrent.id];
    const idleMinutes = speechSince(observations, p?.lastActivity ?? prevCurrent.createdAt);
    if (p?.checkpointPassed) {
      kept.push({ ...prevCurrent, state: "done", finishedAt: at, outcome: "passed" });
      reasons.push(`finished ${label(prevCurrent.skill)}`);
    } else if (p?.checkpointKept) {
      kept.push({ ...prevCurrent, state: "done", finishedAt: at, outcome: "kept" });
      reasons.push(`moved on from ${label(prevCurrent.skill)}; it comes back soon`);
    } else if (idleMinutes > ABANDON_AFTER_MINUTES) {
      kept.push({ ...prevCurrent, state: "set_aside" });
      reasons.push(`set ${label(prevCurrent.skill)} aside for now`);
    } else {
      current = prevCurrent;
    }
  }

  // Skills just finished rest for a while: the next real recordings show whether the change stuck, and if not they
  // come back as a short review.
  const resting = kept.filter(
    (c) => c.state === "done" && speechSince(observations, c.finishedAt ?? c.createdAt) < (c.outcome === "kept" ? KEPT_REST_MINUTES : REST_MINUTES),
  );
  const taken = new Set<string>([...(current ? [current.skill] : []), ...resting.map((c) => c.skill)]);
  const ahead: Chapter[] = [];
  const newChapter = (s: SkillState, why: string): Chapter => ({
    id: `${s.skill.id}@${version}`,
    skill: s.skill.id,
    title: s.skill.action,
    line: chapterLine(s),
    state: "upcoming",
    reason: why,
    steps: stepsFor(s.skill, isReview(s.skill.id, kept)),
    review: isReview(s.skill.id, kept),
    createdAt: at,
  });

  // The planned next chapter stays unless something clearly more important appeared, or it's no longer a problem.
  const prevNext = previous?.chapters.find((c) => c.state === "next");
  const best = candidates.find((s) => !taken.has(s.skill.id));
  if (prevNext && !taken.has(prevNext.skill)) {
    const nextState = stateOf.get(prevNext.skill);
    const stillNeeded = nextState && (nextState.status === "issue" || nextState.status === "watch");
    const outranked = best && best.skill.id !== prevNext.skill && nextState && best.priority > nextState.priority * SWAP_MARGIN;
    if (stillNeeded && !outranked) {
      ahead.push(prevNext);
      taken.add(prevNext.skill);
    } else if (!stillNeeded) {
      reasons.push(`${label(prevNext.skill)} improved, so it left the path`);
    } else if (best) {
      reasons.push(`${label(best.skill.id)} moved ahead of ${label(prevNext.skill)}`);
    }
  }

  // Mastered skills, and short spaced reviews for finished ones that aren't mastered yet.
  const graduated = new Set(previous?.graduated ?? []);
  let reviewAdded = false;
  for (const [skillId, chapters] of finishedBySkill(kept)) {
    const state = stateOf.get(skillId);
    if (state?.status === "issue") {
      if (graduated.delete(skillId)) reasons.push(`${label(skillId)} slipped back, so it's open again`);
      continue;
    }
    const firstFinish = chapters[0].finishedAt ?? chapters[0].createdAt;
    const after = evidenceAfter(observations, skillId, firstFinish);
    if (!graduated.has(skillId) && after.recordings >= GRADUATE_RECORDINGS && after.minutes >= GRADUATE_MINUTES && after.bad <= 1 && state?.status !== "watch") {
      graduated.add(skillId);
      reasons.push(`you've mastered ${label(skillId)}`);
      continue;
    }
    if (graduated.has(skillId) || reviewAdded || current?.skill === skillId || ahead.some((c) => c.skill === skillId)) continue;
    const reviews = chapters.length - 1;
    const lastTouch = chapters.at(-1)!.finishedAt ?? chapters.at(-1)!.createdAt;
    if (reviews < REVIEW_AFTER_MINUTES.length && speechSince(observations, lastTouch) >= REVIEW_AFTER_MINUTES[reviews] && state) {
      ahead.unshift({ ...newChapter(state, "A quick review, so it sticks."), steps: stepsFor(state.skill, true), review: true });
      taken.add(skillId);
      reviewAdded = true;
      reasons.push(`a quick review of ${label(skillId)}`);
    }
  }

  for (const s of candidates) {
    if (ahead.length + (current ? 1 : 0) >= CHAPTERS_AHEAD) break;
    if (taken.has(s.skill.id)) continue;
    taken.add(s.skill.id);
    ahead.push(newChapter(s, whyText(s)));
  }

  if (!current && ahead.length) current = ahead.shift()!;
  const chapters: Chapter[] = [...kept];
  if (current) chapters.push({ ...current, state: "current" });
  ahead.forEach((c, i) => chapters.push({ ...c, state: i === 0 ? "next" : "upcoming" }));

  const previousSkills = new Set(previous?.chapters.filter((c) => c.state !== "done" && c.state !== "set_aside").map((c) => c.skill));
  const added = chapters.filter((c) => (c.state === "next" || c.state === "upcoming") && !previousSkills.has(c.skill));
  if (previous && added.length && !reasons.some((r) => r.includes("moved ahead"))) reasons.push(`added ${added.map((c) => label(c.skill)).join(", ")}`);

  return {
    version,
    createdAt: at,
    recordings: model.recordings,
    reason: reasonFor(trigger, reasons, chapters),
    chapters,
    graduated: [...graduated],
  };
}

/** Finished chapters per skill, oldest first (the first is the full chapter, later ones are reviews). */
function finishedBySkill(history: Chapter[]): Map<string, Chapter[]> {
  const out = new Map<string, Chapter[]>();
  for (const c of history) if (c.state === "done") out.set(c.skill, [...(out.get(c.skill) ?? []), c]);
  for (const list of out.values()) list.sort((a, b) => (a.finishedAt ?? a.createdAt).localeCompare(b.finishedAt ?? b.createdAt));
  return out;
}

/** Minutes of real speech recorded after a moment (each recording counted once). */
export function speechSince(observations: Observation[], since: string): number {
  return speechMinutes(observations.filter((o) => o.at > since));
}

/** Real-speech evidence for a skill since a date: how many recordings, how many minutes of them, and how many were bad. */
export function evidenceAfter(observations: Observation[], skillId: string, since: string): { recordings: number; minutes: number; bad: number } {
  const skill = SKILLS_BY_ID.get(skillId);
  // Mastery needs real speech: kept chapter tries don't count here.
  const obs = observations.filter((o) => o.skill === skillId && o.source !== "chapter" && o.at > since && (o.opportunities ?? 1) > 0);
  if (!skill || !obs.length) return { recordings: 0, minutes: 0, bad: 0 };
  const bad = obs.filter((o) => (skill.kind === "score" ? (o.score ?? 100) < skill.flagAt : (o.errors ?? 0) / (o.opportunities || 1) > skill.flagAt)).length;
  return { recordings: new Set(obs.map((o) => o.sessionId)).size, minutes: speechMinutes(obs), bad };
}

/**
 * Skills worth a chapter, best first: issues, then "watch" skills, with prerequisites moved in front of the skills
 * that depend on them.
 */
export function rankCandidates(model: LearnerModel): SkillState[] {
  const pool = model.states
    .filter((s) => (s.status === "issue" || ((s.status === "watch" || s.status === "too_early") && s.priority > 0)) && hasMaterial(s))
    .sort((a, b) => b.priority - a.priority);
  const inPool = new Map(pool.map((s) => [s.skill.id, s]));
  const ordered: SkillState[] = [];
  const placed = new Set<string>();
  const place = (s: SkillState, depth = 0) => {
    if (placed.has(s.skill.id) || depth > 5) return;
    for (const pre of s.skill.after ?? []) {
      const p = inPool.get(pre);
      if (p) place(p, depth + 1);
    }
    placed.add(s.skill.id);
    ordered.push(s);
  };
  pool.forEach((s) => place(s));
  return ordered;
}

/**
 * Whether the user's recordings give enough to build exercises from: grammar needs a corrected sentence, word choice
 * a real word swap (not a rewrite), answers an example moment. Sounds and fluency can always be practised.
 */
export function hasMaterial(s: SkillState): boolean {
  switch (s.skill.axis) {
    case "grammar":
      return s.examples.some((e) => e.better && e.better !== e.text);
    case "vocabulary":
      return s.examples.some((e) => e.better && isWordSwap(e.text, e.better));
    case "structure":
      return s.examples.length > 0;
    default:
      return true;
  }
}

/** "do a decision" -> "make a decision" is a swap; a whole new sentence is a rewrite. */
export function isWordSwap(said: string, better: string): boolean {
  const a = said.toLowerCase().split(/\s+/);
  const b = better.toLowerCase().split(/\s+/);
  if (a.length > 8 || b.length > 8) return false;
  const shared = a.filter((w) => b.includes(w)).length;
  return a.length <= 2 || shared >= 1;
}

/** The steps of a chapter: the same ladder for every skill, with each area's best kind of practice. */
export function stepsFor(skill: Skill, review = false): StepPlan[] {
  const ladder = LADDERS[skill.axis](skill);
  if (!review) return ladder;
  // A review keeps one hearing step, one practice step and the checkpoint.
  return [ladder[0], ladder.find((s) => s.kind === "say" || s.kind === "retell") ?? ladder[1], ladder[ladder.length - 1]];
}

const LADDERS: Record<Axis, (s: Skill) => StepPlan[]> = {
  pronunciation: (s) =>
    s.id === "pron.phrasing" || s.id === "pron.intonation"
      ? [
          { kind: "hear", title: "Hear yourself" },
          { kind: "spot", title: "Spot the flat or broken phrase" },
          { kind: "say", title: "Say it with shape" },
          { kind: "say", title: "Two more sentences" },
          { kind: "transfer", title: "Say it your way" },
          { kind: "checkpoint", title: "Checkpoint" },
        ]
      : [
          { kind: "hear", title: "Hear the difference" },
          { kind: "spot", title: "Which one did you hear?" },
          { kind: "say", title: "Say your words" },
          { kind: "say", title: "Say it in a sentence" },
          { kind: "transfer", title: "Say it your way" },
          { kind: "checkpoint", title: "Checkpoint" },
        ],
  grammar: () => [
    { kind: "spot", title: "Spot the slip" },
    { kind: "fix", title: "Fix it yourself" },
    { kind: "say", title: "Say it right" },
    { kind: "fix", title: "Two more like it" },
    { kind: "transfer", title: "Use it your way" },
    { kind: "checkpoint", title: "Checkpoint" },
  ],
  vocabulary: () => [
    { kind: "spot", title: "Spot the weaker word" },
    { kind: "fix", title: "Pick a better one" },
    { kind: "say", title: "Say it" },
    { kind: "transfer", title: "Use it your way" },
    { kind: "checkpoint", title: "Checkpoint" },
  ],
  fluency: (s) =>
    s.id === "flu.pace"
      ? [
          { kind: "hear", title: "Hear your pace" },
          { kind: "say", title: "Read at a steady pace" },
          { kind: "retell", title: "Tell it again, calmly" },
          { kind: "checkpoint", title: "Checkpoint" },
        ]
      : [
          { kind: "hear", title: "Hear yourself" },
          { kind: "retell", title: "Tell it in 60 seconds" },
          { kind: "retell", title: "Again in 45" },
          { kind: "retell", title: "And in 30" },
          { kind: "checkpoint", title: "Checkpoint" },
        ],
  structure: () => [
    { kind: "hear", title: "Hear the question" },
    { kind: "spot", title: "What was missing?" },
    { kind: "fix", title: "Put it in order" },
    { kind: "say", title: "Answer it again" },
    { kind: "transfer", title: "A new question" },
    { kind: "checkpoint", title: "Checkpoint" },
  ],
};

/** Lines under chapter titles never run longer than this, so the path stays calm on a phone. */
export const MAX_LINE = 38;

/**
 * The short line under a chapter title, from the user's own speech: the slip and its fix, the words that weren't
 * clear, a number, or how often it happened. Falls back to something shorter whenever the first choice is too long.
 */
export function chapterLine(s: SkillState): string {
  const fits = (t: string) => t.length <= MAX_LINE;
  const { axis, id } = s.skill;
  if (axis === "grammar" || axis === "vocabulary") {
    for (const e of s.examples) {
      if (!e.better || e.better === e.text) continue;
      const { wrong, right } = changedPart(e.text, e.better);
      const line = `“${wrong}” → “${right}”`;
      if (fits(line)) return line;
    }
  }
  if (axis === "pronunciation" && (s.skill.phonemes || id === "pron.final_consonants")) {
    const ws = [...new Set(s.examples.map((e) => e.text.toLowerCase()).filter((w) => /^[a-z'’-]+$/.test(w)))];
    for (const line of [`Unclear in “${ws[0]}” and “${ws[1]}”`, `Unclear in “${ws[0]}”`]) if (!line.includes("undefined") && fits(line)) return line;
  }
  if (id === "flu.pace") {
    const t = s.examples.find((e) => /words a minute/.test(e.text))?.text;
    if (t && fits(t)) return t;
  }
  if ((id === "flu.fillers" || id === "flu.pausing") && s.estimate !== null) {
    // Rate per word, at a typical 140 words a minute.
    const perMinute = Math.max(1, Math.round(s.estimate * 140));
    return id === "flu.fillers" ? `About ${perMinute} filler${perMinute === 1 ? "" : "s"} a minute` : `About ${perMinute} long pause${perMinute === 1 ? "" : "s"} a minute`;
  }
  const recent = Math.min(5, s.recordings);
  const bad = Math.max(1, Math.round(s.persistence * recent));
  return recent ? `In ${bad} of your last ${recent} recordings` : s.skill.label;
}

function isReview(skillId: string, history: Chapter[]): boolean {
  return history.some((c) => c.skill === skillId && c.state === "done");
}

function whyText(s: SkillState): string {
  const ex = s.examples[0]?.text;
  const often = s.persistence >= 0.6 ? "in most of your recent recordings" : "in several recordings";
  return ex ? `It came up ${often}, e.g. "${ex}".` : `It came up ${often}.`;
}

function reasonFor(trigger: ReplanTrigger, reasons: string[], chapters: Chapter[]): string {
  if (trigger === "first") return chapters.length ? "Your first path, built from your recordings so far." : "Not enough recordings yet to build a path.";
  const lead =
    trigger === "user"
      ? "Refreshed with your new recording"
      : trigger === "preferences"
        ? "Updated for your goals and focus"
        : trigger === "chapter_done"
          ? "Chapter finished"
          : `Refreshed after ${REPLAN_AFTER} new recordings`;
  return reasons.length ? `${lead}: ${reasons.join("; ")}.` : `${lead}; nothing needed to change.`;
}

const label = (id: string) => SKILLS_BY_ID.get(id)?.label.toLowerCase() ?? id;
