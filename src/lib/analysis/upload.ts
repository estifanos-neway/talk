import "server-only";
import { awaitSpeakerChoice, failSession, getPending, markProcessing } from "../db";
import { deletePendingAudio, loadPendingAudio, savePendingAudio } from "../pending-audio";
import { diarize, splitTracks, summariseSpeakers, type SpeakerSegment, type SpeakerSummary } from "../speech/diarize";
import { matchSpeaker, type SpeakerMatch } from "../speech/voiceprint";
import { REQUIRED_SAMPLE_RATE } from "../speech/wav";
import type { SessionSource } from "../types";
import { analyseRecording } from "./pipeline";
import { withUsage } from "../usage";
import { BUILT_IN_USER_ID } from "../user";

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
 * otherwise wait for the user to say which voice is theirs.
 */
export async function processUpload(input: { userId?: string; sessionId: string; pcm: Buffer; durationSec: number; topic: string | null; source: SessionSource }) {
  const { userId = BUILT_IN_USER_ID, sessionId, pcm, durationSec, topic, source } = input;
  try {
    const segments = await withUsage({ activity: "upload", sessionId }, () => diarize(pcm));
    const speakers = summariseSpeakers(segments).filter((s) => s.talkSeconds >= 3); // ignore stray one-word blips
    if (speakers.length <= 1) {
      return analyseRecording({ userId, sessionId, source, topic, mic: { pcm, durationSec }, others: null });
    }
    const match = matchSpeaker(pcm, segments);
    if (match?.confident) {
      // The user's voice is clearly recognised: no need to ask.
      const { mine, others } = splitTracks(pcm, segments, match.speaker);
      return analyseRecording({ userId, sessionId, source, topic, mic: { pcm: mine, durationSec }, others: { pcm: others, durationSec } });
    }
    await savePendingAudio(userId, sessionId, pcm);
    awaitSpeakerChoice(sessionId, { topic, source, segments, speakers, match } satisfies PendingUpload);
  } catch (err) {
    console.error(`Upload processing failed for ${sessionId}:`, err);
    failSession(sessionId, err instanceof Error ? err.message : "Couldn't process this recording.");
  }
}

/** Starts the analysis once the user has picked their voice. Returns null if the choice isn't valid. */
export async function chooseSpeaker(sessionId: string, speaker: string, userId = BUILT_IN_USER_ID): Promise<(() => Promise<void>) | null> {
  const pending = getPending<PendingUpload>(sessionId);
  const pcm = await loadPendingAudio(userId, sessionId);
  if (!pending || !pcm || !pending.speakers.some((s) => s.speaker === speaker)) return null;
  markProcessing(sessionId);
  return async () => {
    try {
      const { mine, others } = splitTracks(pcm, pending.segments, speaker);
      const durationSec = pcm.length / (REQUIRED_SAMPLE_RATE * 2);
      await analyseRecording({
        userId,
        sessionId,
        source: pending.source,
        topic: pending.topic,
        mic: { pcm: mine, durationSec },
        others: { pcm: others, durationSec },
      });
    } finally {
      await deletePendingAudio(userId, sessionId).catch((err) => console.error(`Couldn't delete the upload for ${sessionId}:`, err));
    }
  };
}
