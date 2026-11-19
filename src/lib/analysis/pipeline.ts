import "server-only";
import { completeSession, failSession } from "../db";
import { getLanguageModel } from "../llm";
import { assessPronunciation } from "../speech/azure";
import type { SessionReport } from "../types";
import { getCoachFeedback } from "./coach";
import { computeFluency, fluencySkillScore } from "./metrics";

/** Minimum words before analysis is worthwhile. */
const MIN_WORDS = 15;

/**
 * Full analysis of one recording:
 * 1. Azure: transcript, word timings, pronunciation scores
 * 2. Delivery metrics computed locally: pace, fillers, pauses, word variety
 * 3. AI coach: grammar, vocabulary, clarity, lessons
 * 4. Combine into the six tracked skill scores and save.
 */
export async function analyseRecording(sessionId: string, pcm: Buffer, durationSec: number, topic: string | null) {
  try {
    const pronunciation = await assessPronunciation(pcm);
    if (pronunciation.words.length < MIN_WORDS) {
      throw new Error(
        pronunciation.words.length === 0
          ? "No speech was detected. Check your microphone and try again."
          : `Only ${pronunciation.words.length} words were detected. Speak for at least 30 seconds so there's enough to analyse.`,
      );
    }

    const fluency = computeFluency(pronunciation.words, durationSec);
    const model = getLanguageModel();
    const coach = await getCoachFeedback(model, { topic, pronunciation, fluency });

    const report: SessionReport = {
      pronunciation,
      fluency,
      coach,
      model: model.id,
      skills: {
        pronunciation: pronunciation.scores.accuracy,
        fluency: fluencySkillScore(pronunciation.scores.fluency, fluency),
        prosody: pronunciation.scores.prosody,
        grammar: coach.scores.grammar,
        vocabulary: coach.scores.vocabulary,
        clarity: coach.scores.clarity,
      },
    };
    completeSession(sessionId, report);
  } catch (err) {
    console.error(`Analysis failed for session ${sessionId}:`, err);
    failSession(sessionId, err instanceof Error ? err.message : "Analysis failed.");
  }
}
