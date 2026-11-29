import "server-only";
import { completeSession, failSession, recordObservations } from "../db";
import { getLanguageModel } from "../llm";
import { assessPronunciation, resummarise } from "../speech/azure";
import { transcribeOthers } from "../speech/others";
import { shortenSilences, toOriginalMs, type KeptSpan } from "../audio/silence";
import { countHesitations } from "../speech/fillers";
import { learnVoice } from "../speech/voiceprint";
import { saveClips, saveWordClips } from "../clips";
import { momentsFor } from "../moments";
import type { PronunciationResult, SessionReport, SessionSource, TranscriptSegment } from "../types";
import { getCoachFeedback } from "./coach";
import { buildConversation, findLeakage } from "./conversation";
import { computeFluency, fluencySkillScore } from "./metrics";
import { withUsage } from "../usage";
import { endProgress, setStage, startProgress } from "./progress";

/** Minimum words from the user before analysis is worthwhile. */
const MIN_WORDS = 15;

export interface RecordingInput {
  /** Whose recording it is. */
  userId: string;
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
export async function analyseRecording(input: RecordingInput) {
  return withUsage({ userId: input.userId, activity: "analysis", sessionId: input.sessionId }, () => analyse(input));
}

async function analyse({ userId, sessionId, source, topic, mic, others }: RecordingInput) {
  startProgress(sessionId, mic.pcm);
  try {
    // Paid speech services charge by audio length, so long silences are cut out first and times mapped back after.
    const micCut = shortenSilences(mic.pcm);
    const othersCut = others ? shortenSilences(others.pcm) : null;
    const [assessed, othersResult, hesitations] = await Promise.all([
      assessPronunciation(micCut.pcm).then((r) => remapPronunciation(r, micCut.spans)),
      othersCut
        ? transcribeOthers(othersCut.pcm).then((r) => ({ ...r, segments: r.segments.map((seg) => remapSegment(seg, othersCut.spans)) }))
        : Promise.resolve({ segments: [] as TranscriptSegment[], service: null }),
      countHesitations(micCut.pcm).catch((err) => {
        console.warn("Hesitation detection skipped:", err);
        return null;
      }),
    ]);
    const rawPronunciation = assessed;
    const othersSegments = othersResult.segments;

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
    setStage(sessionId, "words");
    const coach = await getCoachFeedback(model, { source, topic, pronunciation, fluency, conversation });

    const report: SessionReport = {
      pronunciation,
      fluency,
      coach,
      conversation,
      leakageRemoved: leaked.size,
      model: model.id,
      usage: {
        micMs: micCut.originalMs,
        micSentMs: micCut.keptMs,
        othersMs: othersCut?.originalMs ?? 0,
        othersSentMs: othersCut?.keptMs ?? 0,
        othersService: othersResult.service,
      },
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
    setStage(sessionId, "moments");
    try {
      report.clips = await saveClips(userId, sessionId, mic.pcm, pronunciation.words, momentsFor(report));
    } catch (err) {
      console.warn("Couldn't save clips:", err); // practice still works, reading the words back instead
    }
    try {
      report.wordClips = await saveWordClips(userId, sessionId, mic.pcm, pronunciation.words);
    } catch (err) {
      console.warn("Couldn't save word clips:", err); // the accent check falls back to the clear version only
    }
    await completeSession(userId, sessionId, report);
    try {
      await recordObservations(userId, sessionId);
    } catch (err) {
      console.warn("Couldn't record skill evidence (it will be rebuilt on the next read):", err);
    }
    try {
      await learnVoice(userId, mic.pcm, pronunciation.segments);
    } catch (err) {
      console.warn("Couldn't update the voice profile:", err);
    }
  } catch (err) {
    console.error(`Analysis failed for session ${sessionId}:`, err);
    await failSession(userId, sessionId, err instanceof Error ? err.message : "Analysis failed.").catch((e) => console.error("Couldn't mark the session failed:", e));
  } finally {
    endProgress(sessionId);
  }
}

function remapSegment<T extends TranscriptSegment>(seg: T, spans: KeptSpan[]): T {
  return { ...seg, startMs: toOriginalMs(spans, seg.startMs), endMs: toOriginalMs(spans, seg.endMs) };
}

/** Moves word and segment times from the shortened audio back onto the original recording's timeline. */
function remapPronunciation(r: PronunciationResult, spans: KeptSpan[]): PronunciationResult {
  if (spans.length === 1 && spans[0].srcMs === 0) return r;
  return {
    ...r,
    segments: r.segments.map((seg) => remapSegment(seg, spans)),
    words: r.words.map((w) => {
      const start = toOriginalMs(spans, w.offsetMs);
      return { ...w, offsetMs: start, durationMs: Math.max(1, toOriginalMs(spans, w.offsetMs + w.durationMs) - start) };
    }),
  };
}
