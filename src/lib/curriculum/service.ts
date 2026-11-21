import "server-only";
import { getAppState, getChapterContentRow, getSession, latestPlan, listObservations, listSessions, listStepProgress, saveChapterContentRow, savePlan, setAppState } from "../db";
import { getLanguageModel } from "../llm";
import { buildChapterContent, CONTENT_VERSION, type ChapterContent } from "./content";
import { proposeGoal } from "./goals";
import { withUsage } from "../usage";
import { buildModel, NO_PREFERENCES, type LearnerModel, type Preferences } from "./model";
import { buildPlan, replanTrigger, type Chapter, type ChapterProgress, type Plan } from "./planner";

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
  requestReplan();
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
  const userAsked = getAppState(REPLAN_REQUESTED_KEY) === "1";
  const trigger = replanTrigger(plan, model, progress, userAsked);
  if (trigger) {
    plan = buildPlan(model, plan, progress, trigger, now, observations);
    savePlan(plan);
    if (userAsked) setAppState(REPLAN_REQUESTED_KEY, "0");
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
