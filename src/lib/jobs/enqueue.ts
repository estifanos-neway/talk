import "server-only";
import { sql } from "drizzle-orm";
import { fromDrizzle } from "pg-boss";
import { createAnalysisJob, deleteAnalysisJob, latestSessionJob, queueSnapshot, recentRunTimes, unfinishedSessionJobs, type JobKind } from "../db";
import { store, queuedAudioKey, queuedAudioPrefix, type QueuedTrack } from "../storage";
import { peaksOf } from "../analysis/progress";
import type { SessionSource } from "../types";
import type { Meter } from "../limits/meter";
import { siteBoss } from "./boss";
import { EMAIL_QUEUE, priorityFor, QUEUES, timeLimitSec, type QueueName } from "./config";
import type { Email } from "../accounts/email";
import { estimateWait, runModel, runSecFor, type Wait } from "./estimate";
import { ensureQueues } from "./queues";

/**
 * Hands work to the worker. The audio goes into the store first (under users/<id>/queue/, deleted when the analysis
 * ends and after 24 hours at the latest), then the job is recorded and queued in one transaction. Nothing waits in
 * memory, so a restart of the site or the worker loses nothing.
 */

/** What a job needs besides its audio. */
export interface JobInput {
  source?: SessionSource;
  topic?: string | null;
  durationSec?: number;
  hasOthers?: boolean;
  speaker?: string;
  /** Where the request came from (a hash of the network), for the limits of people without an account. */
  meter?: Meter | null;
}

/** The job's pg-boss payload: just enough to find its row. */
export interface JobData {
  jobId: string;
  userId: string;
}

let queuesReady: Promise<void> | null = null;

async function boss() {
  const b = await siteBoss();
  queuesReady ??= ensureQueues(b).catch((err) => {
    queuesReady = null;
    throw err;
  });
  await queuesReady;
  return b;
}

async function enqueue(
  userId: string,
  queue: QueueName,
  job: { kind: JobKind; sessionId?: string; attemptId?: string; input: JobInput; audioSec?: number; peaks?: number[] | null; holdSec?: number; uploadKey?: string | null },
): Promise<string> {
  const b = await boss();
  const id = crypto.randomUUID();
  const name = QUEUES[queue].name;
  await createAnalysisJob(userId, { id, queue: name, ...job }, async (tx) => {
    const data: JobData = { jobId: id, userId };
    // The worker enforces the time limit itself; pg-boss's expiry is only the backstop if the worker is gone.
    const startAfter = job.holdSec && job.holdSec > 0 ? job.holdSec : undefined;
    await b.send(name, data, { id, priority: priorityFor(job.audioSec ?? 0), expireInSeconds: timeLimitSec(queue, job.audioSec ?? 0) + 120, startAfter, db: fromDrizzle(tx, sql) });
  });
  return id;
}

async function putAudio(userId: string, sessionId: string, track: QueuedTrack, pcm: Buffer) {
  await store().put(queuedAudioKey(userId, sessionId, track), pcm, "application/octet-stream");
}

/** A recording with the learner's own voice on its own track (and maybe the call audio on another). */
export async function enqueueRecording(
  userId: string,
  sessionId: string,
  input: {
    source: SessionSource;
    topic: string | null;
    mic: { pcm: Buffer; durationSec: number };
    others: { pcm: Buffer; durationSec: number } | null;
    meter?: Meter | null;
    /** Seconds before checking starts (call recordings: an hour, so their owner can remove them first). */
    holdSec?: number;
    /** What the upload is known by, so the same one sent again isn't kept twice (desktop app). */
    uploadKey?: string | null;
  },
) {
  await putAudio(userId, sessionId, "mic", input.mic.pcm);
  if (input.others) await putAudio(userId, sessionId, "others", input.others.pcm);
  return enqueue(userId, "analysis", {
    kind: "recording",
    sessionId,
    input: { source: input.source, topic: input.topic, durationSec: input.mic.durationSec, hasOthers: !!input.others, meter: input.meter ?? null },
    audioSec: input.mic.durationSec + (input.others?.durationSec ?? 0) * 0.3,
    peaks: peaksOf(input.mic.pcm),
    holdSec: input.holdSec,
    uploadKey: input.uploadKey,
  });
}

/**
 * Calls off a recording's analysis because its owner removed it: jobs that haven't started are taken off the queue
 * and forgotten, and its queued audio is deleted. A job already running finds its audio or row gone and stops.
 */
export async function removeSessionJobs(userId: string, sessionId: string) {
  const jobs = await unfinishedSessionJobs(userId, sessionId);
  if (jobs.length) {
    const b = await boss();
    for (const j of jobs) {
      if (j.status === "running") continue;
      await b.deleteJob(j.queue, j.id).catch((err) => console.error(`Couldn't take job ${j.id} off the queue:`, err));
      await deleteAnalysisJob(userId, j.id);
    }
  }
  await store().deletePrefix(queuedAudioPrefix(userId, sessionId));
}

/** An uploaded recording with everyone on one track: the worker splits it by speaker first. */
export async function enqueueUpload(userId: string, sessionId: string, input: { pcm: Buffer; durationSec: number; topic: string | null; source: SessionSource; meter?: Meter | null }) {
  await putAudio(userId, sessionId, "mixed", input.pcm);
  return enqueue(userId, "analysis", {
    kind: "upload",
    sessionId,
    input: { source: input.source, topic: input.topic, durationSec: input.durationSec, meter: input.meter ?? null },
    audioSec: input.durationSec * 1.2,
    peaks: peaksOf(input.pcm),
  });
}

/** The learner said which voice in an upload is theirs: analyse it (its audio is already waiting in uploads/). */
export async function enqueueSpeakerChoice(userId: string, sessionId: string, input: { speaker: string; durationSec: number; peaks: number[] | null; meter?: Meter | null }) {
  return enqueue(userId, "analysis", {
    kind: "speaker",
    sessionId,
    input: { speaker: input.speaker, durationSec: input.durationSec, meter: input.meter ?? null },
    audioSec: input.durationSec,
    peaks: input.peaks,
  });
}

/** A kept free answer from a chapter: a short AI call, so it counts for the learner's other skills too. */
export async function enqueueKeptAttempt(userId: string, attemptId: string) {
  return enqueue(userId, "light", { kind: "attempt", attemptId, input: {} });
}

/** An account email, sent by the worker (paced, retried; see EMAIL_QUEUE). */
export async function enqueueEmail(email: Email) {
  const b = await boss();
  await b.send(EMAIL_QUEUE, email);
}

/** Where a recording's analysis stands, for the waiting screen: its stage, voice shape, and an honest wait. */
export async function analysisStatus(userId: string, sessionId: string): Promise<{ stage: string | null; peaks: number[] | null; wait: Wait | null } | null> {
  const job = await latestSessionJob(userId, sessionId);
  if (!job) return null;
  if (job.status === "done" || job.status === "failed") return { stage: null, peaks: job.peaks, wait: null };
  // Waiting for a service to work again: no honest time to give, only that it will be checked (within 24 hours).
  if (job.status === "paused") return { stage: null, peaks: job.peaks, wait: { state: "paused", ahead: 0, startsInSec: 0, doneInSec: 0 } };
  const queue = (Object.keys(QUEUES) as QueueName[]).find((q) => QUEUES[q].name === job.queue) ?? "analysis";
  // Held (a call recording in its hour to be removed): not in line yet. Starts when the hold ends.
  const holdLeftSec = Math.round((job.queuedAt.getTime() - Date.now()) / 1000);
  if (job.status === "queued" && holdLeftSec > 0) {
    const model = runModel(await recentRunTimes(job.queue));
    return { stage: null, peaks: job.peaks, wait: { state: "held", ahead: 0, startsInSec: holdLeftSec, doneInSec: Math.round(holdLeftSec + runSecFor(model, job.audioSec)) } };
  }
  const [entries, history] = await Promise.all([queueSnapshot(job.queue), recentRunTimes(job.queue)]);
  const wait = estimateWait(entries, job.id, runModel(history), QUEUES[queue].concurrency());
  return { stage: job.stage, peaks: job.peaks, wait };
}
