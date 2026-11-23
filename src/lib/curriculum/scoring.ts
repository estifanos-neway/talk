import "server-only";
import { z } from "zod";
import { getLanguageModel } from "../llm";
import { assessPronunciation, assessScripted } from "../speech/azure";
import { countHesitations } from "../speech/fillers";
import { withUsage } from "../usage";
import { judgeFluency, judgeRead, judgeRubric, judgeWords, type AttemptResult } from "./judge";
import type { PlayerStep } from "./player";
import { SKILLS_BY_ID } from "./skills";

/**
 * Scores one spoken attempt in the chapter player. Read-aloud goes to Azure's scripted assessment; free speech is
 * transcribed by Azure (with word timings), then judged: sounds and fluency by the numbers, answers and grammar by a
 * narrow AI check against the chapter's cues. Every paid call is logged under "practice".
 */

export class NotHeard extends Error {}

const Rubric = z.object({
  cues: z.array(z.object({ label: z.string(), heard: z.boolean() })),
  ok: z.boolean().describe("True when the answer does what the skill asks, well enough for a work conversation."),
  tip: z.string().describe("If not ok: one short, friendly instruction for the next try, under 10 words. Else empty."),
});

export async function scoreAttempt(step: PlayerStep, skillId: string, rule: string, pcm: Buffer, seconds: number): Promise<AttemptResult> {
  if (step.ui.type !== "speak") throw new Error("This step isn't spoken.");
  const { score, cues } = step.ui;
  return withUsage({ activity: "practice" }, async () => {
    if (score.mode === "read") {
      const r = await assessScripted(pcm, score.text);
      if (!r.words.length || !r.recognizedText) throw new NotHeard();
      return judgeRead(r, score.focus, seconds);
    }

    const heard = await assessPronunciation(pcm);
    if (!heard.transcript.trim()) throw new NotHeard();

    if (score.mode === "words") return judgeWords(heard.words, score.words, seconds);
    if (score.mode === "fluency") {
      const hesitations = skillId === "flu.fillers" ? await countHesitations(pcm) : null;
      const total = hesitations ? Object.values(hesitations).reduce((a, b) => a + b, 0) : null;
      return judgeFluency(skillId, { words: heard.words, fluencyScore: heard.scores.fluency, hesitations: total }, seconds);
    }

    const skill = SKILLS_BY_ID.get(skillId);
    const verdict = await getLanguageModel().generateObject({
      system: `You check one short spoken answer from an adult professional practising spoken English at work.
Judge only the skill named, strictly but fairly. Ignore accent, small slips outside the skill, and transcription noise.`,
      schemaName: "practice_check",
      schema: Rubric,
      prompt: `Skill: ${skill?.label ?? skillId} (${skill?.description ?? ""})
Technique: ${rule}
They were asked: "${score.prompt}"
They said: "${heard.transcript}"
For each cue, say whether the answer clearly did it: ${cues.map((c) => `"${c}"`).join(", ") || "(none)"}.`,
    });
    return judgeRubric(verdict, cues, seconds);
  });
}
