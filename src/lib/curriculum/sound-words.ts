import type { SkillState } from "./model";

/** Words that show a sound: ones the user said in their recordings first, then the examples in its description. */
export function soundWords(s: Pick<SkillState, "examples" | "skill">): string[] {
  const own = s.examples.map((e) => e.text.trim().toLowerCase()).filter((t) => /^[a-z']{2,}$/.test(t));
  const fromDescription = [...s.skill.description.matchAll(/\bin ([a-z]+)/gi)].map((m) => m[1].toLowerCase());
  return [...new Set([...own, ...fromDescription])].slice(0, 3);
}
