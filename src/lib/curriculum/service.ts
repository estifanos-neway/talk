import "server-only";
import { getAppState, getChapterContentRow, getSession, latestPlan, listObservations, listSessions, listStepProgress, saveChapterContentRow, savePlan, setAppState } from "../db";
import { getLanguageModel } from "../llm";
import { buildChapterContent, CONTENT_VERSION, type ChapterContent } from "./content";
import { proposeGoal } from "./goals";
import { withUsage } from "../usage";
import { buildModel, NO_PREFERENCES, type LearnerModel, type Preferences, type SkillState } from "./model";
import { momentsFor } from "../moments";
import { buildPlan, chapterLine, replanTrigger, type Chapter, type ChapterProgress, type Plan } from "./planner";

/**
 * Where the curriculum comes together: evidence -> learner model -> path. Called when a page needs the path; it
 * rebuilds the path only when the planner's rules say so (new recordings, a finished chapter, or the user asked).
 */

const PREFERENCES_KEY = "curriculum_preferences";
const REPLAN_REQUESTED_KEY = "curriculum_replan_requested";

export function getPreferences(): Preferences {
  const raw = getAppState(PREFERENCES_KEY);
  if (!raw) return NO_PREFERENCES;
  try {
    return { ...NO_PREFERENCES, ...(JSON.parse(raw) as Partial<Preferences>) };
  } catch {
    return NO_PREFERENCES;
  }
}

/** Saving preferences re-weights the path, so the next read refreshes it. Progress is never touched. */
export function setPreferences(prefs: Preferences) {
  setAppState(PREFERENCES_KEY, JSON.stringify(prefs));
  setAppState(REPLAN_REQUESTED_KEY, "preferences");
}

/**
 * Adds a goal in the user's own words. Returns false when it isn't about speaking (nothing is saved then).
 * Until there's a confirm screen, the proposal is saved as is and can be removed.
 */
export async function addGoal(text: string): Promise<boolean> {
  const proposal = await withUsage({ activity: "goals" }, () => proposeGoal(getLanguageModel(), text));
  if (!proposal.speakingGoal || !Object.keys(proposal.skills).length) return false;
  const prefs = getPreferences();
  const { speakingGoal: _, ...goal } = proposal;
  setPreferences({ ...prefs, goals: [...prefs.goals, { id: crypto.randomUUID(), ...goal }] });
  return true;
}

export function removeGoal(id: string) {
  const prefs = getPreferences();
  setPreferences({ ...prefs, goals: prefs.goals.filter((g) => g.id !== id) });
}

/** The user added a recording to refresh their path (or changed what they focus on). */
export function requestReplan() {
  setAppState(REPLAN_REQUESTED_KEY, "1");
}

export interface Curriculum {
  model: LearnerModel;
  plan: Plan | null;
  progress: Record<string, ChapterProgress>;
  preferences: Preferences;
}

export async function getCurriculum(at?: Date): Promise<Curriculum> {
  const observations = await listObservations(); // awaits the request first, so "now" is the request time
  const now = at ?? new Date();
  const preferences = getPreferences();
  const model = buildModel(observations, preferences, now);
  const progress = progressByChapter();
  let plan = latestPlan();
  const requested = getAppState(REPLAN_REQUESTED_KEY);
  const userAsked = requested === "preferences" ? "preferences" : requested === "1";
  const trigger = replanTrigger(plan, model, progress, userAsked);
  if (trigger) {
    plan = buildPlan(model, plan, progress, trigger, now, observations);
    savePlan(plan);
    if (requested && requested !== "0") setAppState(REPLAN_REQUESTED_KEY, "0");
  }
  return { model, plan, progress, preferences };
}

function progressByChapter(): Record<string, ChapterProgress> {
  const out: Record<string, ChapterProgress> = {};
  for (const row of listStepProgress()) {
    const p = (out[row.chapterId] ??= { done: [], lastActivity: null, checkpointPassed: false });
    p.done.push(row.stepIndex);
    if (!p.lastActivity || row.updatedAt > p.lastActivity) p.lastActivity = row.updatedAt;
    if ((row.result as { checkpointPassed?: boolean } | null)?.checkpointPassed) p.checkpointPassed = true;
  }
  return out;
}

/** The chapter's exercises if they were already made. */
export function storedChapterContent(chapterId: string): ChapterContent | null {
  const c = getChapterContentRow<ChapterContent>(chapterId);
  return c && c.version === CONTENT_VERSION ? c : null;
}

/** The chapter's exercises, made once from the user's recordings (a few cents of AI time) and then kept. */
export async function chapterContent(chapter: Chapter, model: LearnerModel): Promise<ChapterContent> {
  const stored = storedChapterContent(chapter.id);
  if (stored) return stored;
  const state = model.states.find((s) => s.skill.id === chapter.skill);
  if (!state) throw new Error(`Unknown skill ${chapter.skill}`);
  const recent = (await listSessions(5)).filter((s) => s.status === "done" && s.report);
  const topics = recent
    .map((s) => s.topic ?? s.report!.coach.summary.split(/(?<=\.)\s/)[0])
    .filter(Boolean)
    .slice(0, 3)
    .join(" / ");
  // Exercises are set in the situations of the user's goals when they have any, else in their recent recordings.
  const { goals } = getPreferences();
  const goalText = goals.map((g) => `${g.text} (e.g. ${g.situations.slice(0, 3).join("; ")})`).join(". ");
  const context = [goalText && `Their goals: ${goalText}.`, topics && `Recent recordings: ${topics}.`].filter(Boolean).join(" ") || "general office work";
  const content = await withUsage({ activity: "exercises" }, () => buildChapterContent(chapter, state, {
    model: getLanguageModel(),
    report: async (id) => (await getSession(id))?.report ?? null,
    context,
  }));
  saveChapterContentRow(chapter.id, content);
  return content;
}

// --- The path page -----------------------------------------------------------------------------------

export interface PathChapter {
  id: string;
  skill: string;
  axis: string;
  title: string;
  line: string;
  state: "finished" | "current" | "next" | "upcoming";
  mastered: boolean;
  /** Steps done and total, for the current chapter's ring. */
  done: number;
  total: number;
  /** Where tapping it goes. Until the step player exists, the closest practice we already have. */
  href: string;
  /** "Easier after …" when a skill it builds on is still ahead on the path. */
  easierAfter: string | null;
}

export interface PathView {
  goal: string | null;
  chapters: PathChapter[];
  /** The current chapter's moment from the user's own recording, for the desktop panel. */
  moment: { said: string; context: string | null; clip: string | null } | null;
  reason: string | null;
  recordings: number;
}

export async function getPathView(): Promise<PathView> {
  const { model, plan, progress, preferences } = await getCurriculum();
  const stateOf = new Map(model.states.map((s) => [s.skill.id, s]));
  const graduated = new Set(plan?.graduated ?? []);
  const visible = (plan?.chapters ?? []).filter((c) => c.state !== "set_aside");
  const ahead = visible.filter((c) => c.state === "next" || c.state === "upcoming");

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
        line: c.line ?? (s ? chapterLine(s) : ""),
        state: c.state === "done" ? "finished" : c.state === "current" ? "current" : c.state === "next" ? "next" : "upcoming",
        mastered: graduated.has(c.skill),
        done: progress[c.id]?.done.length ?? 0,
        total: c.steps.length,
        href: s ? await practiceHref(s) : "/practice",
        easierAfter: pre && c.state !== "done" ? (pre.title ?? stateOf.get(pre.skill)?.skill.action ?? null) : null,
      } satisfies PathChapter;
    }),
  );

  const current = visible.find((c) => c.state === "current");
  const currentState = current ? stateOf.get(current.skill) : undefined;
  return {
    goal: preferences.goals[0]?.text ?? null,
    chapters,
    moment: currentState ? await momentFor(currentState) : null,
    reason: plan && plan.version > 1 ? plan.reason : null,
    recordings: model.recordings,
  };
}

/** The user's own moment behind a skill: what they said, what led up to it, and their clip if one was saved. */
async function momentFor(s: SkillState): Promise<PathView["moment"]> {
  const ex = s.examples.find((e) => e.text.split(/\s+/).length >= 3) ?? s.examples[0];
  if (!ex) return null;
  const found = await findMoment(s);
  if (found) return { said: found.moment.said, context: found.moment.context, clip: found.clip };
  return { said: ex.text, context: ex.detail && s.skill.axis === "structure" ? ex.detail : null, clip: null };
}

async function findMoment(s: SkillState) {
  const kind = s.skill.axis === "grammar" ? "grammar" : s.skill.axis === "vocabulary" ? "words" : s.skill.axis === "structure" ? "answer" : null;
  if (!kind) return null;
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();
  for (const ex of s.examples) {
    const session = await getSession(ex.sessionId);
    if (!session?.report) continue;
    const moment = momentsFor(session.report).find((m) => m.kind === kind && (norm(m.choice.wrong) === norm(ex.text) || norm(m.said).includes(norm(ex.text))));
    if (moment) return { sessionId: ex.sessionId, moment, clip: session.report.clips?.[moment.index] ? `/api/sessions/${ex.sessionId}/clips/${moment.index}` : null };
  }
  return null;
}

/** Until the chapter player exists: the practice screen that fits the skill best. */
async function practiceHref(s: SkillState): Promise<string> {
  const found = await findMoment(s);
  if (found) return `/sessions/${found.sessionId}/moments/${found.moment.index}`;
  const phoneme = s.examples.find((e) => e.detail && /^[a-z]{1,3}$/.test(e.detail))?.detail ?? s.skill.phonemes?.[0];
  if (s.skill.axis === "pronunciation" && phoneme) return `/practice/sound/${phoneme}`;
  return "/practice";
}
