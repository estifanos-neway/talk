import "server-only";
import { getAppState, latestPlan, listObservations, listStepProgress, savePlan, setAppState } from "../db";
import { buildModel, NO_PREFERENCES, type LearnerModel, type Preferences } from "./model";
import { buildPlan, replanTrigger, type ChapterProgress, type Plan } from "./planner";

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
    plan = buildPlan(model, plan, progress, trigger, now);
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
