import "server-only";
import { completeSession, recordObservations } from "../db";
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
import { setStage } from "./progress";
import { LearnerError } from "../jobs/errors";
import { chargeSpeech, checkCanAnalyse, type Meter } from "../limits";
import { cutToSpeech, slicePcm } from "../limits/clip";
import { hasKept, keptForRetry } from "./kept";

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
  /** Where the request came from, for the limits of people without an account. */
  meter?: Meter | null;
}

/**
 * Full analysis of one recording:
 * 1. Azure: the user's transcript, word timings and pronunciation scores; the others' transcript in parallel
 * 2. Remove other people's voices that leaked into the mic, and build the conversation
 * 3. Delivery metrics: pace, fillers (incl. "um"/"uh" via a second transcriber), pauses, word variety
 * 4. AI coach: grammar, vocabulary, clarity, answers in context, lessons
 * 5. Combine into the tracked skill scores and save.
 * Runs in the worker (src/worker). Throws on failure: a LearnerError when the recording itself is the problem (no
 * speech), anything else when it's ours; the worker decides whether to try again and marks the recording failed.
 */
export async function analyseRecording(input: RecordingInput) {
  return withUsage({ userId: input.userId, activity: "analysis", sessionId: input.sessionId }, () => analyse(input));
}

async function analyse({ userId, sessionId, source, topic, mic, others, meter = null }: RecordingInput) {
  setStage(userId, sessionId, "sounds");
  // The learner's minutes: a recording with more speech than they have left is cut to fit and still analysed.
  const { leftSec } = await checkCanAnalyse(userId, meter);
  // Paid speech services charge by audio length, so long silences are cut out first and times mapped back after.
  const fitted = cutToSpeech(mic.pcm, leftSec);
  const micCut = fitted.cut;
  const recordedSec = mic.durationSec;
  if (fitted.endMs !== null) {
    mic = { pcm: slicePcm(mic.pcm, fitted.endMs), durationSec: fitted.endMs / 1000 };
    if (others) others = { pcm: slicePcm(others.pcm, fitted.endMs), durationSec: Math.min(others.durationSec, fitted.endMs / 1000) };
  }
  const othersCut = others ? shortenSilences(others.pcm) : null;
  const model = getLanguageModel();
  // The coach step needs the AI model: if it refuses everything (no credit), stop before paying for speech scoring.
  // A retry that already has the scoring kept skips this, since it pays nothing until the coach step anyway.
  if (!(await hasKept(userId, sessionId, "pronunciation", micCut.pcm))) await model.ready?.();
  // Every step is waited for, even when one fails: the try's process ends with it, and a paid result still on its way
  // would be lost and paid for again by the retry.
  const [assessedStep, othersStep, hesitationsStep] = await Promise.allSettled([
    keptForRetry(userId, sessionId, "pronunciation", micCut.pcm, () => assessPronunciation(micCut.pcm)).then((r) => remapPronunciation(r, micCut.spans)),
    othersCut
      ? keptForRetry(userId, sessionId, "others", othersCut.pcm, () => transcribeOthers(othersCut.pcm)).then((r) => ({
          ...r,
          segments: r.segments.map((seg) => remapSegment(seg, othersCut.spans)),
        }))
      : Promise.resolve({ segments: [] as TranscriptSegment[], service: null }),
    keptForRetry(userId, sessionId, "hesitations", micCut.pcm, () => countHesitations(micCut.pcm)).catch((err) => {
      console.warn("Hesitation detection skipped:", err);
      return null;
    }),
  ]);
  if (assessedStep.status === "rejected") throw assessedStep.reason;
  if (othersStep.status === "rejected") throw othersStep.reason;
  const rawPronunciation = assessedStep.value;
  const othersResult = othersStep.value;
  const othersSegments = othersResult.segments;
  const hesitations = hesitationsStep.status === "fulfilled" ? hesitationsStep.value : null;

  const leaked = findLeakage(rawPronunciation.segments, othersSegments);
  const pronunciation = leaked.size
    ? resummarise(
        rawPronunciation,
        (w) => ![...leaked].some((s) => w.offsetMs >= s.startMs - 50 && w.offsetMs <= s.endMs + 50),
        (s) => !leaked.has(s),
      )
    : rawPronunciation;

  if (pronunciation.words.length < MIN_WORDS) {
    throw new LearnerError(
      pronunciation.words.length === 0
        ? "No speech from you was detected. Check your microphone and try again."
        : `Only ${pronunciation.words.length} of your words were detected. Speak for at least 30 seconds so there's enough to analyse.`,
    );
  }

  const conversation = others ? buildConversation(pronunciation.segments, othersSegments) : null;
  const fluency = computeFluency(pronunciation.words, mic.durationSec, hesitations, othersSegments);
  setStage(userId, sessionId, "words");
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
    limit: fitted.endMs !== null ? { analysedSec: Math.round(fitted.endMs / 1000), recordedSec: Math.round(recordedSec) } : undefined,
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
  setStage(userId, sessionId, "moments");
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
  // Booked once (a retried job doesn't book again), and only now that the analysis worked.
  await chargeSpeech(userId, { kind: "recording", ref: sessionId, seconds: fitted.speechSec, meter });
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
