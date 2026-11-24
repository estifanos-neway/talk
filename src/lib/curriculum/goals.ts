import { z } from "zod";
import type { LanguageModel } from "../llm/types";
import type { Goal } from "./model";
import { SKILL_LIST } from "./skills";

/**
 * Turns a goal in the user's own words ("explain ML to doctors", "small talk at conferences") into the speaking skills
 * it relies on and the situations to practise in. Talk teaches speaking, not the subject: the goal decides which
 * speaking skills matter most and where exercises are set. The user sees and confirms the result.
 */

const SKILL_IDS = SKILL_LIST.filter((s) => s.measured).map((s) => s.id) as [string, ...string[]];

const GoalDraft = z.object({
  title: z.string().describe("The goal restated in 2-6 plain words, in the user's language, e.g. 'Pitch to investors'."),
  skills: z
    .array(
      z.object({
        id: z.enum(SKILL_IDS),
        weight: z.number().int().min(1).max(3).describe("1 = helps, 2 = matters a lot, 3 = essential for this goal."),
      }),
    )
    .describe("The 3-8 speaking skills this goal relies on most. Only include skills that clearly matter for it."),
  situations: z
    .array(z.string())
    .describe("4-6 concrete speaking situations this goal involves, each under 15 words, e.g. 'An investor asks why now is the right time'."),
  speakingGoal: z.boolean().describe("False if the goal isn't about speaking or communicating at all (e.g. 'learn to code')."),
});

export type GoalProposal = Omit<Goal, "id"> & { speakingGoal: boolean };

const SKILL_GUIDE = SKILL_LIST.filter((s) => s.measured)
  .map((s) => `${s.id}: ${s.label}. ${s.description}`)
  .join("\n");

export async function proposeGoal(model: LanguageModel, text: string): Promise<GoalProposal> {
  const draft = await model.generateObject({
    system: `You help a speaking coach tailor practice to what a person wants to get better at.
Map their goal to the speaking skills it relies on and the situations it involves. The coach only teaches speaking
(pronunciation, fluency, grammar, words, structure and answering questions), not the subject itself.

Skills:
${SKILL_GUIDE}`,
    prompt: `Their goal, in their words: "${text.slice(0, 300)}"`,
    schema: GoalDraft,
    schemaName: "goal_profile",
  });
  const goal = cleanGoal({ text: draft.title.trim() || text.trim(), skills: draft.skills, situations: draft.situations });
  return { ...goal, speakingGoal: draft.speakingGoal };
}

/**
 * Checks a goal before it is kept (from the model, or sent back by the confirm screen): known skills only, no
 * duplicates (keep the highest weight), at most 8; short, distinct situations; a short title.
 */
export function cleanGoal(input: { text: unknown; skills: unknown; situations: unknown }): Omit<Goal, "id"> {
  const skills: Goal["skills"] = {};
  const list = Array.isArray(input.skills)
    ? (input.skills as { id?: unknown; weight?: unknown }[])
    : input.skills && typeof input.skills === "object"
      ? Object.entries(input.skills as Record<string, unknown>).map(([id, weight]) => ({ id, weight }))
      : [];
  for (const s of list) {
    if (typeof s?.id !== "string" || !SKILL_IDS.includes(s.id)) continue;
    const w = Math.max(1, Math.min(3, Math.round(Number(s.weight) || 1))) as 1 | 2 | 3;
    skills[s.id] = Math.max(skills[s.id] ?? 0, w) as 1 | 2 | 3;
  }
  const top = Object.entries(skills)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  const raw = Array.isArray(input.situations) ? input.situations.filter((x): x is string => typeof x === "string") : [];
  const situations = [...new Set(raw.map((x) => x.replace(/\s+/g, " ").trim()))].filter((x) => x && x.split(" ").length <= 20).slice(0, 6);
  const text = typeof input.text === "string" ? input.text.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  return { text, skills: Object.fromEntries(top), situations };
}
