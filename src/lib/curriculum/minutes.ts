import type { StepKind } from "./planner";

/**
 * How long a stop takes, in minutes, from how long each kind of step keeps you busy (listening, choosing, speaking).
 * Rough on purpose: the path shows rounded minutes so learners know what they're starting, never a countdown.
 */
export const STEP_MINUTES: Record<StepKind, number> = {
  hear: 0.5,
  spot: 0.75,
  fix: 0.75,
  say: 1,
  retell: 1.5,
  transfer: 1.5,
  checkpoint: 1.5,
};

/** A one-off slip is shorter than a chapter: four quick steps, one spoken. */
export const MOMENT_STEP_MINUTES: Record<StepKind, number> = { ...STEP_MINUTES, hear: 0.25, spot: 0.25, fix: 0.25, say: 0.5 };

/** Minutes for these steps, rounded to a whole minute (at least 1). */
export function minutesFor(kinds: StepKind[], table: Record<StepKind, number> = STEP_MINUTES): number {
  if (!kinds.length) return 0;
  return Math.max(1, Math.round(kinds.reduce((sum, k) => sum + table[k], 0)));
}

/** Minutes for a number of quick-fix slips (four steps each). */
export function quickMinutes(slips: number): number {
  return slips ? minutesFor(Array.from({ length: slips }, () => MOMENT_KINDS).flat(), MOMENT_STEP_MINUTES) : 0;
}

/** The four steps of a one-off slip: hear it, see why, pick the fix, say it. */
export const MOMENT_KINDS: StepKind[] = ["hear", "spot", "fix", "say"];

/** The short name of each kind of step, shown under the step bar ("Hear yourself · step 1 of 6"). */
export const STEP_LABEL: Record<StepKind, string> = {
  hear: "Hear yourself",
  spot: "See why",
  fix: "Get the fix",
  say: "Say it",
  retell: "Tell it again",
  transfer: "New sentences",
  checkpoint: "Say it freely",
};
