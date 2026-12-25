import "server-only";
import { awaitSpeakerChoice, getPending } from "../db";
import { loadPendingAudio, savePendingAudio } from "../pending-audio";
import { diarize, splitTracks, summariseSpeakers, type SpeakerSegment, type SpeakerSummary } from "../speech/diarize";
import { matchSpeaker, type SpeakerMatch } from "../speech/voiceprint";
import { REQUIRED_SAMPLE_RATE } from "../speech/wav";
import type { SessionSource } from "../types";
import { LearnerError } from "../jobs/errors";
import { keptForRetry } from "./kept";
import { analyseRecording } from "./pipeline";
import type { Meter } from "../limits/meter";
import { withUsage } from "../usage";

interface PendingUpload {
  topic: string | null;
  source: SessionSource;
  segments: SpeakerSegment[];
  speakers: SpeakerSummary[];
  /** The speaker whose voice matches the user's profile best, if any; shown as a suggestion. */
  match: SpeakerMatch | null;
}

/**
 * Uploaded recordings have everyone on one track. Split it by speaker; with one voice, analyse straight away,
 * otherwise park the audio in uploads/ and wait for the user to say which voice is theirs.
 * Runs in the worker; throws on failure (see analyseRecording).
 */
export async function processUpload(input: { userId: string; sessionId: string; pcm: Buffer; durationSec: number; topic: string | null; source: SessionSource; meter?: Meter | null }) {
  const { userId, sessionId, pcm, durationSec, topic, source, meter = null } = input;
  const segments = await withUsage({ userId, activity: "upload", sessionId }, () => keptForRetry(userId, sessionId, "speakers", pcm, () => diarize(pcm)));
  const speakers = summariseSpeakers(segments).filter((s) => s.talkSeconds >= 3); // ignore stray one-word blips
  if (speakers.length <= 1) {
    return analyseRecording({ userId, sessionId, source, topic, mic: { pcm, durationSec }, others: null, meter });
  }
  const match = await matchSpeaker(userId, pcm, segments);
  if (match?.confident) {
    // The user's voice is clearly recognised: no need to ask.
    const { mine, others } = splitTracks(pcm, segments, match.speaker);
    return analyseRecording({ userId, sessionId, source, topic, mic: { pcm: mine, durationSec }, others: { pcm: others, durationSec }, meter });
  }
  await savePendingAudio(userId, sessionId, pcm);
  await awaitSpeakerChoice(userId, sessionId, { topic, source, segments, speakers, match } satisfies PendingUpload);
}

/** Checks a voice choice before it's queued. Returns how long the recording is, or null if the choice isn't valid. */
export async function checkSpeakerChoice(userId: string, sessionId: string, speaker: string): Promise<{ durationSec: number } | null> {
  const pending = await getPending<PendingUpload>(userId, sessionId);
  const pcm = pending ? await loadPendingAudio(userId, sessionId) : null;
  if (!pending || !pcm || !pending.speakers.some((s) => s.speaker === speaker)) return null;
  return { durationSec: pcm.length / (REQUIRED_SAMPLE_RATE * 2) };
}

/** Analyses an upload with the voice the user picked (in the worker). The waiting audio is deleted once the job ends. */
export async function analyseSpeakerChoice(userId: string, sessionId: string, speaker: string, meter: Meter | null = null) {
  const pending = await getPending<PendingUpload>(userId, sessionId);
  const pcm = pending ? await loadPendingAudio(userId, sessionId) : null;
  if (!pending || !pcm) throw new LearnerError("This recording's audio is no longer available. Please upload it again.");
  const { mine, others } = splitTracks(pcm, pending.segments, speaker);
  const durationSec = pcm.length / (REQUIRED_SAMPLE_RATE * 2);
  await analyseRecording({ userId, sessionId, source: pending.source, topic: pending.topic, mic: { pcm: mine, durationSec }, others: { pcm: others, durationSec }, meter });
}
