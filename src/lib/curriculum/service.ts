import "server-only";
import {
  getAppState,
  getChapterContentRow,
  getSession,
  latestPlan,
  listPractisedMoments,
  listObservations,
  listKeptChapterAttempts,
  listSessions,
  listStepProgress,
  markMomentPractised,
  saveChapterContentRow,
  savePlan,
  saveStepProgress,
  setAppState,
} from "../db";
import { getLanguageModel } from "../llm";
import { buildChapterContent, CONTENT_VERSION, type ChapterContent, type ClipRef } from "./content";
import { cleanGoal, proposeGoal } from "./goals";
import { withUsage } from "../usage";
import { buildModel, issueReadiness, NO_PREFERENCES, pickTopIssues, type Goal, type LearnerModel, type Preferences, type SkillState } from "./model";
import { momentsFor, type Moment } from "../moments";
import { buildPlan, chapterLine, replanTrigger, REVIEW_AFTER_MINUTES, KEPT_REST_MINUTES, type Chapter, type ChapterProgress, type Plan } from "./planner";
import type { Measure } from "./judge";
import { momentSteps, playerSteps, type PlayerStep } from "./player";
import { minutesFor, MOMENT_STEP_MINUTES, quickMinutes, STEP_MINUTES } from "./minutes";
import { groupOf, type MomentGroup, type MomentLite } from "./moment-groups";
import { soundWords } from "./sound-words";
import { fineFrom, progressNeeds, skillProgress, skillSeries, type SkillProgress } from "./skill-progress";
export type { MomentGroup } from "./moment-groups";
import type { GoalStatus } from "../goal/daily";
import type { Unscored } from "../limits/words";
import { AXIS_LABEL, SKILLS_BY_ID, type Axis, type Skill } from "./skills";

/**
 * Where the curriculum comes together: evidence -> learner model -> path. Called when a page needs the path; it
 * rebuilds the path only when the planner's rules say so (new recordings, a finished chapter, or the user asked).
 */

const PREFERENCES_KEY = "curriculum_preferences";
const REPLAN_REQUESTED_KEY = "curriculum_replan_requested";

export async function getPreferences(userId: string): Promise<Preferences> {
  const raw = await getAppState(userId, PREFERENCES_KEY);
  if (!raw) return NO_PREFERENCES;
  try {
    return { ...NO_PREFERENCES, ...(JSON.parse(raw) as Partial<Preferences>) };
  } catch {
    return NO_PREFERENCES;
  }
}

/** Saving preferences re-weights the path, so the next read refreshes it. Progress is never touched. */
export async function setPreferences(userId: string, prefs: Preferences) {
  await setAppState(userId, PREFERENCES_KEY, JSON.stringify(prefs));
  await setAppState(userId, REPLAN_REQUESTED_KEY, "preferences");
}

/** At most this many goals, so the path's goal row stays short. */
export const MAX_GOALS = 5;

/**
 * What Talk takes from a goal in the user's own words (a few cents of AI time), without saving it: the user confirms
 * it first. Null when it isn't about speaking.
 */
export async function previewGoal(userId: string, text: string): Promise<Omit<Goal, "id"> | null> {
  const proposal = await withUsage({ userId, activity: "goals" }, () => proposeGoal(getLanguageModel(), text));
  if (!proposal.speakingGoal || !Object.keys(proposal.skills).length) return null;
  const { speakingGoal: _, ...goal } = proposal;
  return goal;
}

/** Keeps a confirmed goal (checked again, since it comes back from the page). False when there's nothing to keep. */
export async function keepGoal(userId: string, input: { text: unknown; skills: unknown; situations: unknown }): Promise<boolean> {
  const goal = cleanGoal(input);
  const prefs = await getPreferences(userId);
  if (!goal.text || !Object.keys(goal.skills).length || prefs.goals.length >= MAX_GOALS) return false;
  await setPreferences(userId, { ...prefs, goals: [...prefs.goals, { id: crypto.randomUUID(), ...goal, by: "you" }] });
  return true;
}

/** Adds a goal in the user's own words without a confirm step (the behind-the-scenes page). False when it isn't about speaking. */
export async function addGoal(userId: string, text: string): Promise<boolean> {
  const goal = await previewGoal(userId, text);
  return goal ? keepGoal(userId, goal) : false;
}

export async function removeGoal(userId: string, id: string) {
  const prefs = await getPreferences(userId);
  await setPreferences(userId, { ...prefs, goals: prefs.goals.filter((g) => g.id !== id) });
}

/** The user added a recording to refresh their path (or changed what they focus on). */
export async function requestReplan(userId: string) {
  await setAppState(userId, REPLAN_REQUESTED_KEY, "1");
}

export interface Curriculum {
  model: LearnerModel;
  plan: Plan | null;
  progress: Record<string, ChapterProgress>;
  preferences: Preferences;
}

export async function getCurriculum(userId: string, at?: Date): Promise<Curriculum> {
  const [observations, preferences, progress, latest, requested] = await Promise.all([
    listObservations(userId),
    getPreferences(userId),
    progressByChapter(userId),
    latestPlan(userId),
    getAppState(userId, REPLAN_REQUESTED_KEY),
  ]);
  const now = at ?? new Date();
  const model = buildModel(observations, preferences, now);
  let plan = latest;
  const userAsked = requested === "preferences" ? "preferences" : requested === "1";
  const trigger = replanTrigger(plan, model, progress, userAsked);
  if (trigger) {
    plan = buildPlan(model, plan, progress, trigger, now, observations);
    plan = await savePlan(userId, plan);
    if (requested && requested !== "0") await setAppState(userId, REPLAN_REQUESTED_KEY, "0");
  }
  return { model, plan, progress, preferences };
}

async function progressByChapter(userId: string): Promise<Record<string, ChapterProgress>> {
  const out: Record<string, ChapterProgress> = {};
  for (const row of await listStepProgress(userId)) {
    const p = (out[row.chapterId] ??= {
      done: [],
      lastActivity: null,
      checkpointPassed: false,
    });
    p.done.push(row.stepIndex);
    if (!p.lastActivity || row.updatedAt > p.lastActivity) p.lastActivity = row.updatedAt;
    const r = row.result as {
      checkpointPassed?: boolean;
      checkpointKept?: boolean;
    } | null;
    if (r?.checkpointPassed) p.checkpointPassed = true;
    if (r?.checkpointKept) p.checkpointKept = true;
  }
  return out;
}

/** The chapter's exercises if they were already made. */
export async function storedChapterContent(userId: string, chapterId: string): Promise<ChapterContent | null> {
  const c = await getChapterContentRow<ChapterContent>(userId, chapterId);
  return c && c.version === CONTENT_VERSION ? c : null;
}

/** The chapter's exercises, made once from the user's recordings (a few cents of AI time) and then kept. */
export async function chapterContent(userId: string, chapter: Chapter, model: LearnerModel): Promise<ChapterContent> {
  const stored = await storedChapterContent(userId, chapter.id);
  if (stored) return stored;
  const state = model.states.find((s) => s.skill.id === chapter.skill);
  if (!state) throw new Error(`Unknown skill ${chapter.skill}`);
  const recent = (await listSessions(userId, 5)).filter((s) => s.status === "done" && s.report);
  const topics = recent
    .map((s) => s.topic ?? s.report!.coach.summary.split(/(?<=\.)\s/)[0])
    .filter(Boolean)
    .slice(0, 3)
    .join(" / ");
  // Exercises are set in the situations of the user's goals when they have any, else in their recent recordings.
  const { goals } = await getPreferences(userId);
  const goalText = goals.map((g) => `${g.text} (e.g. ${g.situations.slice(0, 3).join("; ")})`).join(". ");
  const context =
    [goalText && `Their goals: ${goalText}.`, topics && `Recent recordings: ${topics}.`].filter(Boolean).join(" ") || "general office work";
  const content = await withUsage({ userId, activity: "exercises" }, () =>
    buildChapterContent(chapter, state, {
      model: getLanguageModel(),
      report: async (id) => (await getSession(userId, id))?.report ?? null,
      context,
    }),
  );
  await saveChapterContentRow(userId, chapter.id, content);
  return content;
}

// --- The path page -----------------------------------------------------------------------------------

export interface PathChapter {
  id: string;
  skill: string;
  axis: string;
  title: string;
  /** The skill's short name, e.g. "Word forms", for places with little room (Today's Continue). */
  label: string;
  line: string;
  state: "finished" | "current" | "next" | "upcoming";
  mastered: boolean;
  /** Finished by keeping a last-check score below the bar: it comes back soon. */
  kept: boolean;
  /** Steps done and total, for the current chapter's step bar. */
  done: number;
  total: number;
  /** About how long it takes: what's left on a stop that's started, the whole stop otherwise. 0 when finished. */
  minutes: number;
  /** Where tapping it goes: the chapter player. */
  href: string;
  /** "Easier after …" when a skill it builds on is still ahead on the path. */
  easierAfter: string | null;
  /** Moments from the user's recordings that this chapter covers and they haven't practised yet. */
  moments: MomentGroup | null;
}

export interface PathView {
  goal: string | null;
  chapters: PathChapter[];
  /** The current chapter's moment from the user's own recording, for the desktop panel. */
  moment: { said: string; context: string | null; clip: string | null } | null;
  reason: string | null;
  recordings: number;
  /** One-off slips that no chapter covers yet, practised one by one ("Quick fixes"). */
  quick: (MomentGroup & { href: string; minutes: number }) | null;
  /** Minutes of the user's own speech so far (recordings and lesson tries): a total that only goes up. */
  spokenMinutes: number;
  /** How far along: moments from recent recordings practised, and still to go. */
  progress: { done: number; toGo: number } | null;
  /** The user's goals, with the skills each relies on, to filter the path by goal. */
  goals: { id: string; text: string; skills: string[] }[];
  /** Quick-fix moments, so the path can regroup them when filtered by goal. */
  quickMoments: MomentLite[];
  /** Moments from recent recordings and whether they're practised, for "done" and "to go" under a filter. */
  recentMoments: { skill: string; practised: boolean }[];
}

export async function getPathView(userId: string): Promise<PathView> {
  const { model, plan, progress, preferences } = await getCurriculum(userId);
  const stateOf = new Map(model.states.map((s) => [s.skill.id, s]));
  const graduated = new Set(plan?.graduated ?? []);
  const visible = (plan?.chapters ?? []).filter((c) => c.state !== "set_aside");
  const ahead = visible.filter((c) => c.state === "next" || c.state === "upcoming");
  const ledger = await momentLedger(userId, plan);
  const open = ledger.filter((m) => !m.practised);
  const recent = ledger.filter((m) => m.recency < CHAPTER_FROM_RECORDINGS);
  const recentProgress = recent.length
    ? {
        done: recent.filter((m) => m.practised).length,
        toGo: recent.filter((m) => !m.practised).length,
      }
    : null;

  const chapters: PathChapter[] = await Promise.all(
    visible.map(async (c) => {
      const s = stateOf.get(c.skill);
      const skill = s?.skill;
      const pre = skill?.after?.map((id) => ahead.find((a) => a.skill === id)).find(Boolean);
      return {
        id: c.id,
        skill: c.skill,
        axis: skill?.axis ?? "structure",
        title: c.title ?? skill?.action ?? c.skill,
        label: skill?.label ?? c.title ?? c.skill,
        line: c.line ?? (s ? chapterLine(s) : ""),
        state: c.state === "done" ? "finished" : c.state === "current" ? "current" : c.state === "next" ? "next" : "upcoming",
        mastered: graduated.has(c.skill),
        kept: c.outcome === "kept",
        done: progress[c.id]?.done.length ?? 0,
        total: c.steps.length,
        minutes: c.state === "done" ? 0 : minutesFor(c.steps.filter((_, i) => !progress[c.id]?.done.includes(i)).map((x) => x.kind)),
        href: chapterHref(c.id),
        easierAfter: pre && c.state !== "done" ? (pre.title ?? stateOf.get(pre.skill)?.skill.action ?? null) : null,
        moments: c.state === "done" ? null : groupOf(open.filter((m) => m.skill === c.skill && m.recency < CHAPTER_FROM_RECORDINGS)),
      } satisfies PathChapter;
    }),
  );
  const onPath = new Set(visible.filter((c) => c.state !== "done").map((c) => c.skill));
  const quickOpen = open.filter((m) => !onPath.has(m.skill) && m.recency < QUICK_FROM_RECORDINGS);
  const quick = groupOf(quickOpen);

  const current = visible.find((c) => c.state === "current");
  const currentState = current ? stateOf.get(current.skill) : undefined;
  return {
    goal: preferences.goals[0]?.text ?? null,
    chapters,
    moment: currentState ? await momentFor(userId, currentState) : null,
    reason: plan && plan.version > 1 ? plan.reason : null,
    recordings: model.recordings,
    quick: quick ? { ...quick, href: QUICK_HREF, minutes: quickMinutes(quick.count) } : null,
    spokenMinutes: await spokenMinutes(userId),
    progress: recentProgress,
    goals: preferences.goals.map((g) => ({
      id: g.id,
      text: g.text,
      skills: Object.keys(g.skills),
    })),
    quickMoments: quickOpen.map(({ sessionId, sessionTitle, skill, wrong }) => ({
      sessionId,
      sessionTitle,
      skill,
      wrong,
    })),
    recentMoments: recent.map((m) => ({
      skill: m.skill,
      practised: m.practised,
    })),
  };
}

// --- Moments on the path --------------------------------------------------------------------------

export const QUICK_HREF = "/path/quick";

/** A moment's lesson, in the same player as a chapter. "Quick fixes" adds ?from=quick so it goes on to the next slip. */
export const momentHref = (sessionId: string, index: number, quick = false) =>
  `/path/moments/${encodeURIComponent(sessionId)}/${index}${quick ? "?from=quick" : ""}`;

/** Lessons on one moment share the chapter routes and tables under this id: `moment~<recording>~<index>`. */
const MOMENT_ID = /^moment~([^~]+)~(\d+)$/;
export const momentId = (sessionId: string, index: number) => `moment~${sessionId}~${index}`;
export const isMomentId = (id: string) => MOMENT_ID.test(id);

/** Minutes of the user's own speech: real recordings, plus the tries they kept in lessons. Only ever goes up. */
export async function spokenMinutes(userId: string): Promise<number> {
  const [observations, kept] = await Promise.all([listObservations(userId), listKeptChapterAttempts(userId)]);
  const tries = kept.reduce((sum, a) => sum + (a.seconds ?? 0), 0) / 60;
  return Math.round(issueReadiness(observations).minutes + tries);
}
/** Quick fixes look at the latest recordings only, so old one-off slips don't pile up. */
const QUICK_FROM_RECORDINGS = 5;
/** A chapter shows the moments on its skill from this many recent recordings (older ones are still covered by it). */
const CHAPTER_FROM_RECORDINGS = 10;

export interface MomentRef {
  sessionId: string;
  index: number;
  skill: string;
  wrong: string;
  sessionTitle: string;
  at: string;
  practised: boolean;
  /** Position among recordings with moments, newest first (0 = latest). */
  recency: number;
}

/**
 * Every moment in the user's recordings, and whether it's been practised: on its own (said again), or by finishing
 * a chapter on its skill after the recording was made.
 */
export async function momentLedger(userId: string, plan?: Plan | null): Promise<MomentRef[]> {
  const sessions = (await listSessions(userId, 500)).filter((s) => s.status === "done" && s.report);
  const practised = await listPractisedMoments(userId);
  const finished = (plan === undefined ? await latestPlan(userId) : plan)?.chapters.filter((c) => c.state === "done" && c.finishedAt) ?? [];
  const out: MomentRef[] = [];
  let recency = 0;
  for (const s of sessions) {
    const moments = momentsFor(s.report!);
    if (!moments.length) continue;
    for (const m of moments) {
      const viaChapter = finished.some((c) => c.skill === m.skill && c.finishedAt! > s.createdAt);
      out.push({
        sessionId: s.id,
        index: m.index,
        skill: m.skill,
        wrong: m.choice.wrong,
        sessionTitle: s.topic ?? "Untitled recording",
        at: s.createdAt,
        practised: viaChapter || practised.has(`${s.id}:${m.index}`),
        recency,
      });
    }
    recency++;
  }
  return out;
}

/** The next quick fix to practise, newest recording first, or null when there are none. */
export async function nextQuickFix(userId: string): Promise<MomentRef | null> {
  // Called after marking a moment practised too, so it always reads the ledger fresh.
  const { plan } = await getCurriculum(userId);
  const onPath = new Set((plan?.chapters ?? []).filter((c) => c.state !== "done" && c.state !== "set_aside").map((c) => c.skill));
  return (await momentLedger(userId, plan)).find((m) => !m.practised && !onPath.has(m.skill) && m.recency < QUICK_FROM_RECORDINGS) ?? null;
}

/** The user's own moment behind a skill: what they said, what led up to it, and their clip if one was saved. */
async function momentFor(userId: string, s: SkillState): Promise<PathView["moment"]> {
  const ex = s.examples.find((e) => e.text.split(/\s+/).length >= 3) ?? s.examples[0];
  if (!ex) return null;
  const found = await findMoment(userId, s);
  if (found)
    return {
      said: found.moment.said,
      context: found.moment.context,
      clip: found.clip,
    };
  return {
    said: ex.text,
    context: ex.detail && s.skill.axis === "structure" ? ex.detail : null,
    clip: null,
  };
}

async function findMoment(userId: string, s: SkillState) {
  const kind = s.skill.axis === "grammar" ? "grammar" : s.skill.axis === "vocabulary" ? "words" : s.skill.axis === "structure" ? "answer" : null;
  if (!kind) return null;
  const norm = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^a-z0-9' ]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  for (const ex of s.examples) {
    const session = await getSession(userId, ex.sessionId);
    if (!session?.report) continue;
    const moment = momentsFor(session.report).find(
      (m) => m.kind === kind && (norm(m.choice.wrong) === norm(ex.text) || norm(m.said).includes(norm(ex.text))),
    );
    if (moment)
      return {
        sessionId: ex.sessionId,
        moment,
        clip: session.report.clips?.[moment.index] ? `/api/sessions/${ex.sessionId}/clips/${moment.index}` : null,
      };
  }
  return null;
}

/** Plans made before chapters had titles fall back to the skill's action. */
const titleOf = (c: Chapter) => c.title ?? SKILLS_BY_ID.get(c.skill)?.action ?? c.skill;

export const chapterHref = (id: string) => `/path/${encodeURIComponent(id)}`;

// --- The chapter player ------------------------------------------------------------------------------

export interface ChapterPlayerView {
  id: string;
  skill: string;
  title: string;
  rule: string;
  /** Where the user's own moment came from, e.g. "From your recording on Tuesday". */
  source: string | null;
  steps: PlayerStep[];
  done: number[];
  /** What was kept at each finished step, shown when the user goes back to it. */
  results: Record<number, SavedStep>;
  checkpointPassed: boolean;
  state: Chapter["state"];
  /** Minutes each step takes (not rounded), for "about 6 min" and "3 min left" under the step bar. */
  stepMinutes: number[];
  /** A lesson on one moment from a recording rather than a chapter: which slip it is, and where it sits on the path. */
  moment: { quick: boolean; position: string | null } | null;
  /** Set while a limit stops scoring: spoken steps are practised without a score, and nothing is sent. */
  unscored?: Unscored | null;
}

/** A finished step's kept result. */
export interface SavedStep {
  ok: boolean;
  pills?: { text: string; good: boolean }[];
  say?: string;
  hits?: string[];
  measure?: Measure;
}

/** A chapter on the path that can be played (finished and set-aside ones can be replayed too). */
export async function findChapter(userId: string, id: string): Promise<{ chapter: Chapter; curriculum: Curriculum } | null> {
  const curriculum = await getCurriculum(userId);
  const chapter = curriculum.plan?.chapters.find((c) => c.id === id);
  return chapter ? { chapter, curriculum } : null;
}

/** Everything the chapter player needs. Makes the exercises the first time (a few seconds and cents of AI time). */
export async function getChapterPlayer(userId: string, id: string): Promise<ChapterPlayerView | null> {
  const found = await findChapter(userId, id);
  if (!found) return null;
  const { chapter, curriculum } = found;
  const content = await chapterContent(userId, chapter, curriculum.model);
  const p = curriculum.progress[id];
  const clip = "moment" in content ? content.moment.clip : "spot" in content ? content.spot.clip : null;
  const src = clip
    ? await sourceOf(userId, clip.url)
    : await (async () => {
        // No saved clip: name the recording the chapter's example came from instead.
        const said = ("spot" in content ? content.spot.said : "moment" in content ? content.moment.said : "").toLowerCase();
        const own = (curriculum.model.states.find((st) => st.skill.id === chapter.skill)?.examples ?? []).filter(
          (e) => !e.sessionId.startsWith("chapter:"),
        );
        const sid = (own.find((e) => said && said.includes(e.text.toLowerCase())) ?? own[0])?.sessionId;
        return sid ? sourceOf(userId, `/api/sessions/${sid}/`) : null;
      })();
  return {
    id,
    skill: chapter.skill,
    title: titleOf(chapter),
    rule: content.rule,
    source: src?.line ?? null,
    steps: playerSteps(chapter, content, { task: src?.topic }),

    done: p?.done ?? [],
    results: Object.fromEntries(
      (await listStepProgress(userId, id)).map((r) => [r.stepIndex, savedStep(r.result)]),
    ),
    checkpointPassed: p?.checkpointPassed ?? false,
    state: chapter.state,
    stepMinutes: chapter.steps.map((s) => STEP_MINUTES[s.kind]),
    moment: null,
  };
}

// --- A lesson on one moment (a quick fix, or "Practise this moment" in a recording) ------------------------------

async function loadMoment(userId: string, sessionId: string, index: number): Promise<{ moment: Moment; clip: ClipRef | null; topic: string | null; at: string; all: Moment[] } | null> {
  const session = await getSession(userId, sessionId);
  if (!session?.report) return null;
  const all = momentsFor(session.report);
  const moment = all.find((m) => m.index === index);
  if (!moment) return null;
  const clip = session.report.clips?.[index] ? { url: `/api/sessions/${sessionId}/clips/${index}` } : null;
  return { moment, clip, topic: session.topic, at: session.createdAt, all };
}

/** Where a moment sits on the path: the chapter on its skill when there is one, else "Quick fixes". */
export async function momentStop(userId: string, skill: string): Promise<{ title: string; href: string | null }> {
  const { plan } = await getCurriculum(userId);
  const c = (plan?.chapters ?? []).find((x) => x.skill === skill && x.state !== "done" && x.state !== "set_aside");
  return c ? { title: titleOf(c), href: chapterHref(c.id) } : { title: "Quick fixes", href: QUICK_HREF };
}

/** The player for one moment. `quick`: opened from "Quick fixes", so it says which slip of how many it is. */
export async function getMomentPlayer(userId: string, sessionId: string, index: number, quick: boolean): Promise<ChapterPlayerView | null> {
  const found = await loadMoment(userId, sessionId, index);
  if (!found) return null;
  const { moment, clip, topic, at } = found;
  // The topic's own full stop goes, so the hint doesn't end in ".”."
  const name = topic?.trim().replace(/[.!?]+$/, "");
  const from = name ? `from “${name.length > 50 ? name.slice(0, 48).trimEnd() + "…" : name}”` : `from your recording on ${dayName(at)}`;
  const steps = momentSteps(moment, clip, from, !quick);
  const stop = await momentStop(userId, moment.skill);
  let position: string | null = null;
  if (quick) {
    const { plan } = await getCurriculum(userId);
    const ledger = await momentLedger(userId, plan);
    const onPath = new Set((plan?.chapters ?? []).filter((c) => c.state !== "done" && c.state !== "set_aside").map((c) => c.skill));
    const open = ledger.filter((m) => !m.practised && !onPath.has(m.skill) && m.recency < QUICK_FROM_RECORDINGS);
    const at = open.findIndex((m) => m.sessionId === sessionId && m.index === index);
    if (open.length > 1 && at >= 0) position = `slip ${at + 1} of ${open.length}`;
  }
  return {
    id: momentId(sessionId, index),
    skill: moment.skill,
    title: quick ? "Quick fixes" : stop.title,
    rule: moment.why,
    source: null,
    steps,
    done: [],
    results: {},
    checkpointPassed: false,
    state: "current",
    stepMinutes: steps.map((s) => MOMENT_STEP_MINUTES[s.kind]),
    moment: { quick, position },
  };
}

/** One step of a chapter, as the player shows it, for scoring an attempt on the server. */
export async function chapterStep(userId: string, id: string, index: number): Promise<{ step: PlayerStep; skill: string; rule: string } | null> {
  const m = id.match(MOMENT_ID);
  if (m) {
    const got = await loadMoment(userId, m[1], Number(m[2]));
    const step = got && momentSteps(got.moment, got.clip, null)[index];
    return step ? { step, skill: got.moment.skill, rule: got.moment.why } : null;
  }
  const found = await findChapter(userId, id);
  const content = found && (await storedChapterContent(userId, id));
  if (!found || !content) return null;
  const step = playerSteps(found.chapter, content)[index];
  return step ? { step, skill: found.chapter.skill, rule: content.rule } : null;
}

function savedStep(raw: unknown): SavedStep {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    ok: Boolean(r.ok ?? r.checkpointPassed),
    pills: Array.isArray(r.pills) ? (r.pills as SavedStep["pills"]) : undefined,
    say: typeof r.say === "string" ? r.say : undefined,
    hits: Array.isArray(r.hits) ? (r.hits as string[]) : undefined,
    measure: r.measure && typeof r.measure === "object" ? (r.measure as Measure) : undefined,
  };
}

/** Saves a finished step. The checkpoint's outcome comes from the server-scored attempt the user kept. */
export async function saveChapterStep(userId: string, id: string, index: number, result: Record<string, unknown>) {
  // A moment's lesson is short and isn't resumed: only finishing it is kept (it marks the moment practised).
  if (isMomentId(id)) return;
  await saveStepProgress(userId, id, index, result);
}

export interface FinishView {
  finished: boolean;
  kept: boolean;
  next: { id: string; title: string; line: string; href: string; minutes: number } | null;
  /** The one number that got better in this lesson: the first try against the last one. */
  improved: { label: string; before: string; after: string } | null;
  /** Totals that only go up. */
  spokenMinutes: number;
  addedMinutes: number;
  stopsFinished: number;
  /** When it comes back, in minutes of new speech (never days). Null for a moment, which doesn't come back. */
  reviewAfterMinutes: number | null;
  /** A quick fix with more slips to go: the player goes straight on to the next one. */
  continueTo: string | null;
  /** The daily goal after this lesson; justMet the first time it's reached today (the ring closes). Added by the steps route. */
  goal?: GoalStatus & { justMet: boolean };
  /** Practised without a score (a limit stops scoring): when scoring is back. A chapter's last check waits for it. */
  unscored?: Unscored;
  /** For a guest after a win: the invite to create an account (src/lib/guest/invites.ts). Added by the steps route. */
  invite?: "first-fix" | "first-stop" | "win" | null;
}

/** The next stop on the path to offer at the end of a lesson (not the one just done). */
async function nextStop(userId: string, plan: Plan | null, progress: Record<string, ChapterProgress>, skip: string | null): Promise<FinishView["next"]> {
  const c = plan?.chapters.find((x) => x.state === "current" && x.id !== skip) ?? plan?.chapters.find((x) => x.state === "next" && x.id !== skip);
  if (c)
    return {
      id: c.id,
      title: titleOf(c),
      line: c.line ?? "",
      href: chapterHref(c.id),
      minutes: minutesFor(c.steps.filter((_, i) => !progress[c.id]?.done.includes(i)).map((x) => x.kind)),
    };
  const quick = await nextQuickFix(userId);
  if (!quick) return null;
  const view = await getPathView(userId);
  return view.quick ? { id: "quick", title: "Quick fixes", line: `${view.quick.count} slip${view.quick.count === 1 ? "" : "s"}`, href: QUICK_HREF, minutes: view.quick.minutes } : null;
}

/**
 * Something to practise that costs nothing to open, for someone whose minutes are used: a lesson already made for them
 * (making one is a paid call), a quick fix, or a finished lesson to go over again.
 */
export async function freeStop(userId: string, skip: string): Promise<FinishView["next"]> {
  const { plan, progress } = await getCurriculum(userId);
  const made = async (c: Chapter) => c.id !== skip && (await storedChapterContent(userId, c.id)) !== null;
  const stop = (c: Chapter, line: string): FinishView["next"] => {
    const left = c.steps.filter((_, i) => !progress[c.id]?.done.includes(i));
    return { id: c.id, title: titleOf(c), line, href: chapterHref(c.id), minutes: minutesFor((left.length ? left : c.steps).map((x) => x.kind)) };
  };
  const chapters = plan?.chapters ?? [];
  for (const c of chapters) if ((c.state === "current" || c.state === "next") && (await made(c))) return stop(c, c.line ?? "");
  const quick = await nextQuickFix(userId);
  if (quick) return { id: "quick", title: "Quick fixes", line: "", href: QUICK_HREF, minutes: quickMinutes(1) };
  for (const c of [...chapters].reverse()) if (c.state === "done" && (await made(c))) return stop(c, "Once more");
  return null;
}

/** A chapter whose exercises aren't made yet. Making them is a paid call, so it waits while a limit stops scoring. */
export async function chapterToMake(userId: string, id: string): Promise<{ title: string } | null> {
  if (await storedChapterContent(userId, id)) return null;
  const found = await findChapter(userId, id);
  return found && { title: titleOf(found.chapter) };
}

/**
 * After the last step: re-reads the curriculum (a passed checkpoint finishes the chapter and rebuilds the path) and
 * returns what improved, the totals, and what's next on the path. A moment's lesson marks the moment practised.
 */
export async function finishChapter(userId: string, id: string, opts: { quick?: boolean } = {}): Promise<FinishView> {
  const attempts = (await listKeptChapterAttempts(userId)).filter((a) => a.chapterId === id);
  const added = Math.round(attempts.reduce((sum, a) => sum + (a.seconds ?? 0), 0) / 60);
  const m = id.match(MOMENT_ID);
  if (m) {
    await markMomentPractised(userId, m[1], Number(m[2]));
    const { plan, progress } = await getCurriculum(userId);
    const next = opts.quick ? await nextQuickFix(userId) : null;
    return {
      finished: true,
      kept: false,
      next: next ? null : await nextStop(userId, plan, progress, null),
      improved: null,
      spokenMinutes: await spokenMinutes(userId),
      addedMinutes: added,
      stopsFinished: Object.values(progress).filter((p) => p.checkpointPassed || p.checkpointKept).length,
      reviewAfterMinutes: null,
      continueTo: next ? momentHref(next.sessionId, next.index, true) : null,
    };
  }
  const { plan, progress } = await getCurriculum(userId);
  const finished = Boolean(progress[id]?.checkpointPassed);
  const kept = !finished && Boolean(progress[id]?.checkpointKept);
  return {
    finished,
    kept,
    next: await nextStop(userId, plan, progress, id),
    improved: improvement(attempts),
    spokenMinutes: await spokenMinutes(userId),
    addedMinutes: added,
    stopsFinished: Object.values(progress).filter((p) => p.checkpointPassed || p.checkpointKept).length,
    reviewAfterMinutes: finished ? REVIEW_AFTER_MINUTES[0] : kept ? KEPT_REST_MINUTES : null,
    continueTo: null,
  };
}

/** The first kept try against the last one, on the same measure (e.g. "clarity 62 → 84", "heard 1/3 → 3/3"). */
function improvement(attempts: { result: unknown }[]): FinishView["improved"] {
  const measures = attempts.map((a) => (a.result as { measure?: Measure } | null)?.measure).filter((x): x is Measure => Boolean(x));
  const last = measures.at(-1);
  const first = last && measures.find((x) => x.label === last.label);
  if (!first || !last || first === last) return null;
  const better = last.lower ? last.value < first.value : last.value > first.value;
  if (!better) return null;
  const show = (x: Measure) => (typeof x.target === "number" && x.label === "heard" ? `${x.value}/${x.target}` : String(Math.round(x.value)));
  return { label: last.label.charAt(0).toUpperCase() + last.label.slice(1), before: show(first), after: show(last) };
}

/** The recording a chapter's material came from: a line to show, and what it was about (the task). */
async function sourceOf(userId: string, clipUrl: string): Promise<{ line: string; topic: string | null } | null> {
  const id = clipUrl.match(/^\/api\/sessions\/([^/]+)\//)?.[1];
  const session = id ? await getSession(userId, id) : null;
  if (!session) return null;
  const at = new Date(session.createdAt);
  const days = (Date.now() - at.getTime()) / 86_400_000;
  const when = days < 6 ? at.toLocaleDateString("en-US", { weekday: "long" }) : at.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  // What they were talking about says why the change matters (e.g. "explain it to a 12-year-old": simpler words).
  const topic = session.topic?.trim();
  if (topic)
    return {
      line: `From your recording on ${when}: “${topic.length > 70 ? topic.slice(0, 68).trimEnd() + "…" : topic}”`,
      topic,
    };
  return { line: `From your recording on ${when}`, topic: null };
}

// --- Goals and focus -----------------------------------------------------------------------------------

export interface GoalsView {
  goals: { id: string; text: string; by: "you" | "talk"; skills: { id: string; label: string; weight: 1 | 2 | 3 }[]; situations: string[] }[];
  focus: Axis[];
  /** Sounds Talk heard differently, each with one of the user's words and what they decided (null: not yet). */
  accent: AccentItem[];
  canAdd: boolean;
}

/** A sound counts as "just my accent" when its skill, or one of its sounds (older saves), was marked. */
export const isAccentOk = (s: Skill, accentOk: string[]) => accentOk.includes(s.id) || Boolean(s.phonemes?.some((p) => accentOk.includes(p)));

const rate = (s: SkillState) => (s.opportunities ? s.errors / s.opportunities : 0);

export async function getGoalsView(userId: string): Promise<GoalsView> {
  const { preferences } = await getCurriculum(userId);
  const accent = await getAccentItems(userId);
  return {
    goals: preferences.goals.map((g) => ({
      id: g.id,
      text: g.text,
      by: g.by ?? "you",
      skills: Object.entries(g.skills)
        .sort((a, b) => b[1] - a[1])
        .map(([id, weight]) => ({ id, label: SKILLS_BY_ID.get(id)?.label ?? id, weight })),
      situations: g.situations,
    })),
    focus: preferences.focus,
    accent,
    canAdd: preferences.goals.length < MAX_GOALS,
  };
}

export async function setFocus(userId: string, focus: Axis[]) {
  const valid = focus.filter((a) => a in AXIS_LABEL);
  await setPreferences(userId, { ...(await getPreferences(userId)), focus: [...new Set(valid)] });
}

/** Marks or unmarks a sound as "just my accent". Clears older per-sound marks for it too. */
export async function setAccentOk(userId: string, skillId: string, on: boolean) {
  await setAccentChoice(userId, skillId, on ? "accent" : null);
}

// --- Your accent: sounds Talk heard differently, and what the user decided about each -------------------

export type AccentChoice = "accent" | "coach";

export interface AccentItem {
  id: string;
  label: string;
  /** One of the user's own words with this sound, and their voice saying it when a word clip was saved. */
  word: string | null;
  clip: string | null;
  /** When the clip was recorded, e.g. "Tuesday". */
  when: string | null;
  choice: AccentChoice | null;
}

/** Records the user's choice for a sound ("it's my accent" or "coach me"), or clears it. Re-weights the path. */
export async function setAccentChoice(userId: string, skillId: string, choice: AccentChoice | null) {
  const s = SKILLS_BY_ID.get(skillId);
  if (!s?.phonemes?.length) return;
  const prefs = await getPreferences(userId);
  const accentOk = prefs.accentOk.filter((x) => x !== s.id && !s.phonemes!.includes(x));
  const accentCoach = (prefs.accentCoach ?? []).filter((x) => x !== s.id);
  await setPreferences(userId, { ...prefs, accentOk: choice === "accent" ? [...accentOk, s.id] : accentOk, accentCoach: choice === "coach" ? [...accentCoach, s.id] : accentCoach });
}

const dayName = (iso: string) => {
  const at = new Date(iso);
  const days = (Date.now() - at.getTime()) / 86_400_000;
  return days < 1 && at.getDate() === new Date().getDate() ? "today" : days < 6 ? at.toLocaleDateString("en-US", { weekday: "long" }) : at.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

/**
 * The accent list: every sound Talk heard differently in the user's recordings (and any they already decided on),
 * undecided ones first. Each comes with the newest saved clip of the user saying a word with that sound.
 */
export async function getAccentItems(userId: string): Promise<AccentItem[]> {
  const { model, preferences } = await getCurriculum(userId);
  const sessions = (await listSessions(userId, 60)).filter((x) => x.status === "done" && x.report?.wordClips?.length);
  const choiceOf = (s: SkillState): AccentChoice | null =>
    isAccentOk(s.skill, preferences.accentOk) ? "accent" : (preferences.accentCoach ?? []).includes(s.skill.id) ? "coach" : null;
  return model.states
    .filter((s) => s.skill.phonemes?.length && s.skill.measured)
    .map((s) => ({ s, choice: choiceOf(s) }))
    .filter(({ s, choice }) => choice || s.errors > 0)
    .sort((a, b) => Number(a.choice !== null) - Number(b.choice !== null) || b.s.priority - a.s.priority || rate(b.s) - rate(a.s))
    .slice(0, 8)
    .map(({ s, choice }) => {
      let clip: { word: string; url: string; at: string } | null = null;
      for (const session of sessions) {
        const i = session.report!.wordClips!.findIndex((w) => w.skill === s.skill.id);
        if (i >= 0) {
          clip = { word: session.report!.wordClips![i].word, url: `/api/sessions/${session.id}/word-clips/${i}`, at: session.createdAt };
          break;
        }
      }
      const word = clip?.word ?? soundWords(s)[0] ?? null;
      return { id: s.skill.id, label: s.skill.label, word, clip: clip?.url ?? null, when: clip ? dayName(clip.at) : null, choice };
    });
}

// --- What's holding you back (the top issues) ------------------------------------------------------------

/** Why each area matters, in one plain line. */
const WHY: Record<Axis, string> = {
  pronunciation: "When a sound blurs, people have to guess the word.",
  fluency: "Smooth speech keeps people on your ideas, not the gaps.",
  grammar: "Small slips pull attention away from what you mean.",
  vocabulary: "The right word lands your point the first time.",
  structure: "A clear shape lets people follow and remember you.",
};

/** A short spoken task that brings out each area, for issues without a chapter yet. */
const PRACTICE_PROMPT: Record<Axis, string> = {
  pronunciation: "Describe your favourite place in your city and why people should visit it.",
  fluency: "Tell the story of your last week at work, from Monday to today, without stopping.",
  grammar: "Explain what changed in your work this month, and what you will do differently next month.",
  vocabulary: "Explain a tool or idea from your work to someone who has never heard of it.",
  structure: "Someone asks: what are you working on, and why does it matter? Give your main point first.",
};

export interface IssueView {
  skill: string;
  label: string;
  axis: Axis;
  why: string;
  /** What Talk counts, e.g. "In 4 of your last 5 recordings". */
  seen: string;
  examples: { said: string; better: string | null; detail: string | null; clip: ClipRef | null }[];
  /** Pronunciation sounds can be marked "just my accent". */
  accent: boolean;
  chapter: { href: string; title: string; done: boolean } | null;
  /** Where tapping it goes, and what that is: its chapter, or a short practice set up for this skill. */
  href: string;
  action: string;
  /** An early sign: leaning towards an issue, not certain yet. Shown so a couple of recordings already say something. */
  early: boolean;
}

export interface IssuesView {
  issues: IssueView[];
  /** Too little speech to say anything yet: how many more minutes. */
  needs: { moreMinutes: number } | null;
  /** Things leaning towards an issue, not certain yet. */
  watching: string[];
  /** Sounds marked as "just my accent", left out here. */
  accentOk: { id: string; label: string }[];
  recordings: number;
  /** Minutes of real speech so far. */
  minutes: number;
}

export async function getIssuesView(userId: string): Promise<IssuesView> {
  const [{ model, plan, preferences }, observations] = await Promise.all([getCurriculum(userId), listObservations(userId)]);
  const ready = issueReadiness(observations);
  const marked = (s: SkillState) => isAccentOk(s.skill, preferences.accentOk);
  const undecidedSound = (s: SkillState) => Boolean(s.skill.phonemes?.length) && !marked(s) && !(preferences.accentCoach ?? []).includes(s.skill.id);
  const top = topWithEarlySigns(model.states.filter((s) => !marked(s)));
  const chapters = (plan?.chapters ?? []).filter((c) => c.state !== "set_aside");
  const issues = await Promise.all(
    top.map(async (s): Promise<IssueView> => {
      const c = chapters.find((x) => x.skill === s.skill.id && x.state !== "done") ?? chapters.find((x) => x.skill === s.skill.id);
      const own = s.examples.filter((e) => !e.sessionId.startsWith("chapter:"));
      return {
        skill: s.skill.id,
        label: s.skill.label,
        axis: s.skill.axis,
        why: WHY[s.skill.axis],
        seen: s.persistence > 0 ? `In ${Math.round(s.persistence * Math.min(5, s.recordings))} of your last ${Math.min(5, s.recordings)} recordings` : `Across ${s.recordings} recordings`,
        examples: await Promise.all(own.slice(0, 3).map((e) => issueExample(userId, s, e))),
        accent: Boolean(s.skill.phonemes?.length),
        chapter: c ? { href: chapterHref(c.id), title: titleOf(c), done: c.state === "done" } : null,
        // A sound nobody has decided about yet may just be an accent: check that first, then coach it.
        href: undecidedSound(s) ? `/accent/${encodeURIComponent(s.skill.id)}` : c ? chapterHref(c.id) : `/practice?topic=${encodeURIComponent(PRACTICE_PROMPT[s.skill.axis])}`,
        action: undecidedSound(s)
          ? "Is it just your accent? Check it in a few seconds"
          : c
            ? `${c.state === "done" ? "Again: " : ""}${titleOf(c)} · ${c.steps.length} steps`
            : "A 2-minute practice for it",
        early: s.status !== "issue",
      };
    }),
  );
  return {
    issues,
    needs: ready.moreMinutes ? { moreMinutes: ready.moreMinutes } : null,
    watching: model.states.filter((s) => s.status === "watch" && !marked(s) && !top.includes(s)).map((s) => s.skill.label),
    accentOk: model.states.filter((s) => s.skill.phonemes?.length && marked(s)).map((s) => ({ id: s.skill.id, label: s.skill.label })),
    recordings: ready.recordings,
    minutes: ready.minutes,
  };
}

/** The top issues, topped up with early signs (leaning towards an issue) when there are fewer than three. */
function topWithEarlySigns(states: SkillState[], count = 3): SkillState[] {
  const top = pickTopIssues(states, count);
  const early = states.filter((s) => s.status === "watch").sort((a, b) => b.priority - a.priority);
  return [...top, ...early].slice(0, count);
}

/** One example of an issue in the user's own words, with their voice when a saved clip covers it. */
async function issueExample(userId: string, s: SkillState, e: SkillState["examples"][number]): Promise<IssueView["examples"][number]> {
  const base = { said: e.text, better: e.better ?? null, detail: e.detail ?? null, clip: null as ClipRef | null };
  const session = await getSession(userId, e.sessionId);
  const report = session?.report;
  if (!report) return base;
  const kind = s.skill.axis === "grammar" ? "grammar" : s.skill.axis === "vocabulary" ? "words" : s.skill.axis === "structure" ? "answer" : null;
  if (kind) {
    const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();
    const m = momentsFor(report).find((x) => x.kind === kind && (norm(x.choice.wrong) === norm(e.text) || norm(x.said).includes(norm(e.text))));
    if (m && report.clips?.[m.index]) return { ...base, clip: { url: `/api/sessions/${e.sessionId}/clips/${m.index}` } };
  }
  if (e.startMs !== undefined && e.endMs !== undefined)
    for (const [n, c] of Object.entries(report.clips ?? {}))
      if (c.startMs <= e.startMs && c.endMs >= e.endMs)
        return { ...base, clip: { url: `/api/sessions/${e.sessionId}/clips/${n}`, fromMs: Math.max(0, e.startMs - c.startMs - 250), toMs: e.endMs - c.startMs + 250 } };
  return base;
}

/** A one-line summary of the top issues, for Today's row: their names, or what Talk still needs. */
export async function issuesSummary(userId: string): Promise<string> {
  const [{ model, preferences }, observations] = await Promise.all([getCurriculum(userId), listObservations(userId)]);
  const top = topWithEarlySigns(model.states.filter((s) => !isAccentOk(s.skill, preferences.accentOk)));
  if (top.length) return top.map((s) => s.skill.label).join(", ");
  const r = issueReadiness(observations);
  if (r.moreMinutes) return `${r.moreMinutes} more minute${r.moreMinutes === 1 ? "" : "s"} of speech to find out`;
  return "Nothing stands out right now";
}

// --- Progress: proof you're improving -------------------------------------------------------------------

export interface ProgressView {
  recordings: number;
  minutes: number;
  chaptersFinished: number;
  mastered: string[];
  /** Then and now for the skills on the path (and mastered ones), when there's enough to compare. */
  skills: {
    id: string;
    label: string;
    kind: "rate" | "score";
    flagAt: number;
    progress: SkillProgress | null;
    mastered: boolean;
    /** Until it can be compared: how many more recordings, and minutes of speech, it needs. */
    needs: { recordings: number; minutes: number };
    /** One point per recording (0-1, higher is better), and where "fine" starts on that scale. */
    series: { at: string; value: number }[];
    fine: number;
  }[];
}

export async function getProgressView(userId: string): Promise<ProgressView> {
  const [{ plan, progress }, observations] = await Promise.all([getCurriculum(userId), listObservations(userId)]);
  const ready = issueReadiness(observations);
  const graduated = new Set(plan?.graduated ?? []);
  const ids = [...new Set([...(plan?.chapters ?? []).filter((c) => c.state !== "set_aside").map((c) => c.skill), ...graduated])];
  const skills = ids
    .map((id) => SKILLS_BY_ID.get(id))
    .filter((s): s is Skill => Boolean(s))
    .map((s) => ({ id: s.id, label: s.label, kind: s.kind, flagAt: s.flagAt, progress: skillProgress(s, observations), mastered: graduated.has(s.id), needs: progressNeeds(s, observations), series: skillSeries(s, observations), fine: fineFrom(s) }))
    // Ones with something to show first, the clearest gains on top.
    .sort((a, b) => rank(b.progress) - rank(a.progress));
  return {
    recordings: ready.recordings,
    minutes: ready.minutes,
    chaptersFinished: Object.values(progress).filter((p) => p.checkpointPassed || p.checkpointKept).length,
    mastered: [...graduated].map((id) => SKILLS_BY_ID.get(id)?.label ?? id),
    skills,
  };
}

const rank = (p: SkillProgress | null) => (!p ? 0 : p.direction === "better" ? 3 : p.direction === "steady" ? 2 : 1);
