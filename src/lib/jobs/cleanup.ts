import "server-only";
import { failSession, finishAnalysisJob, getAnalysisJob, latestSessionJob, orphanedProcessingSessions, retryAnalysisJob, UNFINISHED, unfinishedJobsWithQueueState, type JobStatus } from "../db";
import { sweepExpiredUploads } from "../pending-audio";
import { queuedAudioPrefix, queuePrefix, store } from "../storage";
import { QUEUED_AUDIO_MAX_AGE_MS } from "./config";
import { MESSAGES } from "./errors";

/**
 * The worker's clean-up, every 10 minutes (pg-boss schedule):
 * 1. Uploads waiting for a voice choice for more than 24 hours: deleted.
 * 2. Audio waiting for analysis for more than 24 hours: deleted, and its job and recording marked failed.
 * 3. Jobs pg-boss gave up on while no worker was there to say so (a crash on the last try): marked failed.
 * 4. Recordings stuck "processing" with no job at all (left by a crash or an older version): marked failed.
 * Returns what it did, for the log.
 */
export async function cleanUp(now = Date.now()) {
  const done = { uploads: 0, queuedAudio: 0, settledJobs: 0, orphanedSessions: 0 };
  done.uploads = await sweepExpiredUploads(now);

  const s = store();
  for (const userId of await s.folders("users/")) {
    let prefix: string;
    try {
      prefix = queuePrefix(userId);
    } catch {
      continue; // not a user folder we wrote
    }
    for (const o of await s.list(prefix)) {
      if (now - o.lastModified.getTime() <= QUEUED_AUDIO_MAX_AGE_MS) continue;
      await s.delete(o.key);
      done.queuedAudio++;
      const sessionId = o.key.slice(prefix.length).split("/")[0];
      const job = await latestSessionJob(userId, sessionId);
      if (job && UNFINISHED.includes(job.status as JobStatus)) await finishAnalysisJob(userId, job.id, { status: "failed", error: MESSAGES.expired, detail: "Audio older than 24 hours." });
    }
  }

  // A minute's grace, so a job that was just queued is never mistaken for a lost one.
  for (const j of await unfinishedJobsWithQueueState(new Date(now - 60_000))) {
    if (j.state === "retry" && j.status === "running") {
      await retryAnalysisJob(j.userId, j.id, "The worker stopped during this try.");
    } else if (j.state === null || j.state === "failed" || j.state === "cancelled" || j.state === "completed") {
      const row = await getAnalysisJob(j.userId, j.id);
      if (!row || row.status === "done" || row.status === "failed") continue;
      await finishAnalysisJob(j.userId, j.id, { status: "failed", error: MESSAGES.ours, detail: `Settled by the clean-up: the queue reports "${j.state ?? "gone"}".` });
      if (j.sessionId) await store().deletePrefix(queuedAudioPrefix(j.userId, j.sessionId)).catch(() => {});
      done.settledJobs++;
    }
  }

  for (const s of await orphanedProcessingSessions(new Date(now - 6 * 3600_000))) {
    await failSession(s.userId, s.id, MESSAGES.interrupted);
    done.orphanedSessions++;
  }
  return done;
}
