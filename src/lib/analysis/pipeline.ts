import "server-only";
import { completeSession, failSession, recordObservations } from "../db";
import { getLanguageModel } from "../llm";
import { assessPronunciation, resummarise, transcribe } from "../speech/azure";
import { countHesitations } from "../speech/fillers";
import { learnVoice } from "../speech/voiceprint";
import { saveClips } from "../clips";
import { momentsFor } from "../moments";
import type { SessionReport, SessionSource, TranscriptSegment } from "../types";
import { getCoachFeedback } from "./coach";
import { buildConversation, findLeakage } from "./conversation";
import { computeFluency, fluencySkillScore } from "./metrics";

/** Minimum words from the user before analysis is worthwhile. */
const MIN_WORDS = 15;

export interface RecordingInput {
  sessionId: string;
  source: SessionSource;
  topic: string | null;
  /** The user's own voice (mic track). */
  mic: { pcm: Buffer; durationSec: number };
  /** Everyone else on the call (call-audio track), if the recording has one. */
  others: { pcm: Buffer; durationSec: number } | null;
}

/**
 * Full analysis of one recording:
 * 1. Azure: the user's transcript, word timings and pronunciation scores; the others' transcript in parallel
 * 2. Remove other people's voices that leaked into the mic, and build the conversation
 * 3. Delivery metrics: pace, fillers (incl. "um"/"uh" via a second transcriber), pauses, word variety
 * 4. AI coach: grammar, vocabulary, clarity, answers in context, lessons
 * 5. Combine into the tracked skill scores and save.
 */
export async function analyseRecording({ sessionId, source, topic, mic, others }: RecordingInput) {
  try {
    const [rawPronunciation, othersSegments, hesitations] = await Promise.all([
      assessPronunciation(mic.pcm),
      others ? transcribe(others.pcm) : Promise.resolve([] as TranscriptSegment[]),
      countHesitations(mic.pcm).catch((err) => {
        console.warn("Hesitation detection skipped:", err);
        return null;
      }),
    ]);

    const leaked = findLeakage(rawPronunciation.segments, othersSegments);
    const pronunciation = leaked.size
      ? resummarise(
          rawPronunciation,
          (w) => ![...leaked].some((s) => w.offsetMs >= s.startMs - 50 && w.offsetMs <= s.endMs + 50),
          (s) => !leaked.has(s),
        )
      : rawPronunciation;

    if (pronunciation.words.length < MIN_WORDS) {
      throw new Error(
        pronunciation.words.length === 0
          ? "No speech from you was detected. Check your microphone and try again."
          : `Only ${pronunciation.words.length} of your words were detected. Speak for at least 30 seconds so there's enough to analyse.`,
      );
    }

    const conversation = others ? buildConversation(pronunciation.segments, othersSegments) : null;
    const fluency = computeFluency(pronunciation.words, mic.durationSec, hesitations, othersSegments);
    const model = getLanguageModel();
    const coach = await getCoachFeedback(model, { source, topic, pronunciation, fluency, conversation });

    const report: SessionReport = {
      pronunciation,
      fluency,
      coach,
      conversation,
      leakageRemoved: leaked.size,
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
    try {
      report.clips = await saveClips(sessionId, mic.pcm, pronunciation.words, momentsFor(report));
    } catch (err) {
      console.warn("Couldn't save clips:", err); // practice still works, reading the words back instead
    }
    completeSession(sessionId, report);
    try {
      recordObservations(sessionId);
    } catch (err) {
      console.warn("Couldn't record skill evidence (it will be rebuilt on the next read):", err);
    }
    try {
      learnVoice(mic.pcm, pronunciation.segments);
    } catch (err) {
      console.warn("Couldn't update the voice profile:", err);
    }
  } catch (err) {
    console.error(`Analysis failed for session ${sessionId}:`, err);
    failSession(sessionId, err instanceof Error ? err.message : "Analysis failed.");
  }
}
