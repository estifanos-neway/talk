import "server-only";
import { getChapterAttempt, setChapterAttemptReport } from "../db";
import { getLanguageModel } from "../llm";
import { getCoachFeedback } from "../analysis/coach";
import { computeFluency, fluencySkillScore } from "../analysis/metrics";
import type { SessionReport } from "../types";
import { withUsage } from "../usage";
import type { AttemptSpeech } from "./scoring";

/** Below this many words an answer says too little about grammar or word choice to be worth an AI call. */
const MIN_WORDS = 15;

/**
 * Analyses a kept free answer from a chapter like a short practice recording (grammar, word choice, clarity, sounds,
 * fluency), so it counts for the user's other skills too, not just the chapter's. It reuses the transcript and word
 * scores from scoring the try; only the coach is a new, paid call (logged under "practice"). Never throws.
 */
export async function analyseKeptAttempt(userId: string, id: string) {
  try {
    const attempt = await getChapterAttempt(userId, id);
    const speech = attempt?.speech as AttemptSpeech | null | undefined;
    if (!attempt || !speech?.pronunciation || attempt.report) return;
    const pronunciation = speech.pronunciation;
    if (pronunciation.words.length < MIN_WORDS) return;
    const fluency = computeFluency(pronunciation.words, attempt.seconds, null);
    const model = getLanguageModel();
    const coach = await withUsage({ userId, activity: "practice" }, () =>
      getCoachFeedback(model, { source: "practice", topic: speech.prompt, pronunciation, fluency, conversation: null }),
    );
    const report: SessionReport = {
      pronunciation,
      fluency,
      coach,
      conversation: null,
      leakageRemoved: 0,
      model: model.id,
      skills: {
        pronunciation: pronunciation.scores.accuracy,
        fluency: fluencySkillScore(pronunciation.scores.fluency, fluency),
        prosody: pronunciation.scores.prosody,
        grammar: coach.scores.grammar,
        vocabulary: coach.scores.vocabulary,
        clarity: coach.scores.clarity,
        relevance: coach.scores.relevance,
      },
    };
    await setChapterAttemptReport(userId, id, report);
  } catch (err) {
    console.warn("Couldn't analyse the kept chapter answer:", err);
  }
}
