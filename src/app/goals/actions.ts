"use server";

import { revalidatePath } from "next/cache";
import { keepGoal, previewGoal, removeGoal, setAccentChoice, setAccentOk, setFocus } from "@/lib/curriculum/service";
import { noteIfOutage } from "@/lib/limits/alerts";
import type { Axis } from "@/lib/curriculum/skills";
import { SKILLS_BY_ID } from "@/lib/curriculum/skills";
import { currentUserId } from "@/lib/current-user";

export type GoalPreview =
  | { ok: true; goal: { text: string; skills: { id: string; label: string; weight: 1 | 2 | 3 }[]; situations: string[] } }
  | { ok: false; reason: "not_speaking" | "empty" | "failed" | "paused" };

/** What Talk takes from a goal, not saved yet. */
export async function previewGoalAction(text: string): Promise<GoalPreview> {
  const t = text.replace(/\s+/g, " ").trim().slice(0, 300);
  if (t.length < 3) return { ok: false, reason: "empty" };
  try {
    const goal = await previewGoal(await currentUserId(), t);
    if (!goal) return { ok: false, reason: "not_speaking" };
    return {
      ok: true,
      goal: {
        text: goal.text,
        skills: Object.entries(goal.skills)
          .sort((a, b) => b[1] - a[1])
          .map(([id, weight]) => ({ id, label: SKILLS_BY_ID.get(id)?.label ?? id, weight })),
        situations: goal.situations,
      },
    };
  } catch (e) {
    console.error("goal preview failed", e);
    // The AI account refuses everything (no credit): the owner is told, and the page says it's on Talk's side.
    if (await noteIfOutage(e)) return { ok: false, reason: "paused" };
    return { ok: false, reason: "failed" };
  }
}

function refresh() {
  revalidatePath("/goals");
  revalidatePath("/path");
  revalidatePath("/");
}

export async function keepGoalAction(goal: { text: string; skills: { id: string; weight: number }[]; situations: string[] }): Promise<boolean> {
  const ok = await keepGoal(await currentUserId(), goal);
  refresh();
  return ok;
}

export async function removeGoalAction(id: string) {
  await removeGoal(await currentUserId(), String(id));
  refresh();
}

export async function setFocusAction(focus: string[]) {
  await setFocus(await currentUserId(), focus as Axis[]);
  refresh();
}

export async function setAccentAction(skillId: string, on: boolean) {
  await setAccentOk(await currentUserId(), String(skillId), Boolean(on));
  refresh();
}

/** The accent check: "it's my accent" or "coach me" for one sound. */
export async function setAccentChoiceAction(skillId: string, choice: "accent" | "coach") {
  await setAccentChoice(await currentUserId(), String(skillId), choice === "accent" ? "accent" : "coach");
  refresh();
  revalidatePath("/accent");
}
