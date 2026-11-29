import "server-only";
import { getAnalysisJob } from "../db";
import { analyseRecording } from "../analysis/pipeline";
import { analyseSpeakerChoice, processUpload } from "../analysis/upload";
import { analyseKeptAttempt } from "../curriculum/attempt-analysis";
import { queuedAudioKey, store, type QueuedTrack } from "../storage";
import type { SessionSource } from "../types";
import type { JobInput } from "./enqueue";
import { LearnerError } from "./errors";

/**
 * Does the work of one job. Runs in a child process of the worker (src/worker/index.ts), so a job that hangs or runs
 * past its time limit can be stopped for real. Throws on failure; the worker decides whether to try again.
 */
export async function runJob(userId: string, jobId: string): Promise<void> {
  const job = await getAnalysisJob(userId, jobId);
  if (!job) throw new Error(`Job ${jobId} not found.`);
  const input = job.input as JobInput;
  const sessionId = job.sessionId;
  const source: SessionSource = input.source ?? "practice";
  const topic = input.topic ?? null;

  switch (job.kind) {
    case "recording": {
      if (!sessionId) throw new Error("A recording job needs a session.");
      const mic = await loadTrack(userId, sessionId, "mic");
      const others = input.hasOthers ? await loadTrack(userId, sessionId, "others") : null;
      return analyseRecording({
        userId,
        sessionId,
        source,
        topic,
        mic: { pcm: mic, durationSec: input.durationSec ?? mic.length / 32000 },
        others: others ? { pcm: others, durationSec: others.length / 32000 } : null,
        meter: input.meter ?? null,
      });
    }
    case "upload": {
      if (!sessionId) throw new Error("An upload job needs a session.");
      const pcm = await loadTrack(userId, sessionId, "mixed");
      return processUpload({ userId, sessionId, pcm, durationSec: input.durationSec ?? pcm.length / 32000, topic, source, meter: input.meter ?? null });
    }
    case "speaker":
      if (!sessionId || !input.speaker) throw new Error("A voice-choice job needs a session and a speaker.");
      return analyseSpeakerChoice(userId, sessionId, input.speaker, input.meter ?? null);
    case "attempt":
      if (!job.attemptId) throw new Error("An attempt job needs an attempt.");
      return analyseKeptAttempt(userId, job.attemptId);
    default:
      throw new Error(`Unknown job kind "${job.kind}".`);
  }
}

async function loadTrack(userId: string, sessionId: string, track: QueuedTrack): Promise<Buffer> {
  const obj = await store().get(queuedAudioKey(userId, sessionId, track));
  if (!obj) throw new LearnerError("This recording's audio is no longer available. Please record or upload it again.");
  return obj.body;
}
