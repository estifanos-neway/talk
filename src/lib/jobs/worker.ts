import "server-only";
import { fork, type ChildProcess } from "node:child_process";
import type { Job, JobWithMetadata, PgBoss } from "pg-boss";
import { finishAnalysisJob, getAnalysisJob, pauseAnalysisJob, pausedAnalysisJobs, recordLimitAlert, requeueAnalysisJob, retryAnalysisJob, startAnalysisJob, type AnalysisJobRow } from "../db";
import { sendOutageAlert } from "../limits/alerts";
import { dayKey } from "../limits/periods";
import { deletePendingAudio } from "../pending-audio";
import { queuedAudioPrefix, store } from "../storage";
import { CLEANUP_CRON, CLEANUP_QUEUE, EMAIL_QUEUE, emailGapMs, priorityFor, QUEUES, REMINDERS_CRON, REMINDERS_QUEUE, timeLimitSec, type QueueName } from "./config";
import type { JobData } from "./enqueue";
import type { Email } from "../accounts/email";
import { MESSAGES, providerOutage } from "./errors";
import { ensureQueues } from "./queues";

/** How one try ended. */
export type Outcome =
  | { ok: true }
  | { ok: false; learner: boolean; message: string; timedOut?: boolean };

/** Runs one try of a job and reports how it ended; never throws. The worker uses forkExecutor; tests pass their own. */
export type Executor = (job: { userId: string; jobId: string }, limitSec: number, signal: AbortSignal) => Promise<Outcome>;

/**
 * Runs each try in a fresh child process (`node <script> --run-job <userId> <jobId>`), so a try that hangs or runs
 * past its limit is really stopped (killed), and a crash or memory blow-up in one analysis can't take the worker down.
 */
export function forkExecutor(script: string, execArgv: string[] = process.execArgv): Executor & { stopAll(): void } {
  const children = new Set<ChildProcess>();
  const run: Executor = ({ userId, jobId }, limitSec, signal) =>
    new Promise<Outcome>((resolve) => {
      let outcome: Outcome | null = null;
      const child = fork(script, ["--run-job", userId, jobId], { execArgv, stdio: "inherit" });
      children.add(child);
      const kill = (why: Outcome) => {
        outcome ??= why;
        child.kill("SIGKILL");
      };
      const timer = setTimeout(() => kill({ ok: false, learner: false, timedOut: true, message: `Stopped after ${limitSec} s (time limit).` }), limitSec * 1000);
      const onAbort = () => kill({ ok: false, learner: false, message: "Stopped: the worker lost this job (shutting down, or its claim expired)." });
      signal.addEventListener("abort", onAbort, { once: true });
      child.on("message", (m) => {
        outcome ??= m as Outcome;
      });
      child.on("exit", (code, sig) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
        children.delete(child);
        resolve(outcome ?? { ok: false, learner: false, message: `The analysis process ended without a result (exit ${code ?? sig}).` });
      });
      child.on("error", (err) => kill({ ok: false, learner: false, message: `Couldn't start the analysis process: ${err.message}` }));
    });
  return Object.assign(run, {
    stopAll() {
      for (const c of children) c.kill("SIGKILL");
    },
  });
}

/** Deletes the audio a finished job no longer needs (the queue copy, and the waiting upload after a voice choice). */
async function removeJobAudio(job: AnalysisJobRow) {
  if (!job.sessionId) return;
  try {
    await store().deletePrefix(queuedAudioPrefix(job.userId, job.sessionId));
    if (job.kind === "speaker") await deletePendingAudio(job.userId, job.sessionId);
  } catch (err) {
    console.error(`Couldn't delete the audio of job ${job.id} (the clean-up will retry):`, err);
  }
}

/** One try of one job: mark it running, run it, then settle it (done, failed for good, or back on the queue). */
export async function handleJob(
  job: Pick<JobWithMetadata<JobData>, "data" | "retryCount" | "retryLimit" | "signal">,
  queue: QueueName,
  execute: Executor,
  afterDone?: (job: AnalysisJobRow) => Promise<unknown>,
) {
  const { jobId, userId } = job.data;
  const row = await getAnalysisJob(userId, jobId);
  if (!row || row.status === "done" || row.status === "failed") return; // already settled, e.g. by the clean-up
  await startAnalysisJob(userId, jobId);
  const started = Date.now();
  const outcome = await execute({ userId, jobId }, timeLimitSec(queue, row.audioSec), job.signal);
  const took = `${Math.round((Date.now() - started) / 1000)} s`;

  if (outcome.ok) {
    await finishAnalysisJob(userId, jobId, { status: "done" });
    await removeJobAudio(row);
    console.log(`Job ${jobId} (${row.kind}) done in ${took}.`);
    // Follow-ups (the daily goal's note) never undo a finished job.
    await afterDone?.(row).catch((err) => console.error(`After job ${jobId}:`, err));
    return;
  }
  // The AI or speech service refuses everything until its account is fixed (no credits, a dead key): keep the audio
  // and pause the job; resumePaused() picks it up again later. The learner was not at fault, and nothing is lost.
  const outage = !outcome.learner && !outcome.timedOut ? providerOutage(outcome.message) : null;
  if (outage) {
    await pauseAnalysisJob(userId, jobId, outcome.message);
    console.warn(`Job ${jobId} (${row.kind}) paused: ${outage} refuses requests (${outcome.message.slice(0, 200)}).`);
    await alertOutage(outage, outcome.message);
    return; // pg-boss marks this entry done; the job gets a fresh entry when it's resumed
  }
  const last = job.retryCount >= job.retryLimit;
  if (outcome.learner || outcome.timedOut || last) {
    const error = outcome.learner ? outcome.message : outcome.timedOut ? MESSAGES.tooLong : MESSAGES.ours;
    await finishAnalysisJob(userId, jobId, { status: "failed", error, detail: outcome.learner ? null : outcome.message });
    await removeJobAudio(row);
    console.warn(`Job ${jobId} (${row.kind}) failed after ${took} on try ${job.retryCount + 1}: ${outcome.message}`);
    return;
  }
  await retryAnalysisJob(userId, jobId, outcome.message);
  console.warn(`Job ${jobId} (${row.kind}) will be tried again (try ${job.retryCount + 1} failed after ${took}): ${outcome.message}`);
  throw new Error(outcome.message); // pg-boss puts it back on the queue after a pause
}

/** Tells the owner once a day per provider that it refuses requests and recordings are waiting. Never throws. */
async function alertOutage(provider: "openai" | "azure", message: string) {
  try {
    const first = await recordLimitAlert({ period: dayKey(new Date()), kind: `${provider}-down`, spent: 0, cap: 0 });
    if (first) await sendOutageAlert(provider, message);
  } catch (err) {
    console.error("[jobs] outage alert not sent:", (err as Error).message);
  }
}

/** How long a paused job waits before it's tried again: 10 minutes, doubling with each try, at most 2 hours. */
export const pauseDelayMs = (attempts: number) => Math.min(2 * 3600_000, 10 * 60_000 * 2 ** Math.max(0, attempts - 1));

/**
 * Puts paused jobs back in line. With `all` (a job just finished well, so the services work again) every paused job
 * goes; otherwise only the oldest one that has waited long enough (pauseDelayMs), as a probe, so a long outage costs
 * one try at a time and not one per waiting recording. Returns how many went back.
 */
export async function resumePaused(boss: PgBoss, opts: { all?: boolean; now?: number } = {}): Promise<number> {
  const now = opts.now ?? Date.now();
  const paused = await pausedAnalysisJobs();
  const due = opts.all ? paused : paused.filter((j) => !j.startedAt || now - j.startedAt.getTime() >= pauseDelayMs(j.attempts)).slice(0, 1);
  for (const j of due) {
    const queue = (Object.keys(QUEUES) as QueueName[]).find((q) => QUEUES[q].name === j.queue) ?? "analysis";
    // The finished queue entry keeps the job's id for a week; it goes, and an entry with the same id takes its place.
    await boss.deleteJob(j.queue, j.id);
    const data: JobData = { jobId: j.id, userId: j.userId };
    await boss.send(j.queue, data, { id: j.id, priority: priorityFor(j.audioSec), expireInSeconds: timeLimitSec(queue, j.audioSec) + 120 });
    await requeueAnalysisJob(j.userId, j.id); // only if still paused: the worker may have started it already
  }
  if (due.length) console.log(`Resumed ${due.length} paused job${due.length === 1 ? "" : "s"}.`);
  return due.length;
}

export interface WorkOptions {
  pollingIntervalSeconds?: number;
  /** The daily reminders' run, every 5 minutes. */
  reminders?: () => Promise<void>;
  /** Called after a job finished well. */
  afterDone?: (job: AnalysisJobRow) => Promise<unknown>;
  /** Sends one queued account email (throws to have it tried again later). */
  sendEmail?: (email: Email) => Promise<void>;
}

/** Starts working the queues and the schedules (clean-up, reminders). */
export async function startWorking(boss: PgBoss, execute: Executor, cleanup: () => Promise<void>, opts: WorkOptions = {}) {
  await ensureQueues(boss);
  for (const key of Object.keys(QUEUES) as QueueName[]) {
    const q = QUEUES[key];
    await boss.work(
      q.name,
      { batchSize: 1, localConcurrency: q.concurrency(), includeMetadata: true, pollingIntervalSeconds: opts.pollingIntervalSeconds ?? 2 },
      async ([job]: JobWithMetadata<JobData>[]) =>
        handleJob(job, key, execute, async (row) => {
          // The services work: whatever was paused waiting for them goes back in line now.
          await resumePaused(boss, { all: true }).catch((err) => console.error("Couldn't resume paused jobs:", err));
          await opts.afterDone?.(row);
        }),
    );
  }
  if (opts.sendEmail) {
    const send = opts.sendEmail;
    // One at a time and a little apart, so a burst of sign-ups goes out at Resend's pace instead of being refused.
    await boss.work(EMAIL_QUEUE, { batchSize: 1, localConcurrency: 1, pollingIntervalSeconds: 1 }, async ([job]: Job<Email>[]) => {
      try {
        await send(job.data);
      } finally {
        await new Promise((r) => setTimeout(r, emailGapMs()));
      }
    });
  }
  await boss.work(CLEANUP_QUEUE, { pollingIntervalSeconds: 30 }, async () => {
    await cleanup();
    await resumePaused(boss);
  });
  await boss.schedule(CLEANUP_QUEUE, CLEANUP_CRON);
  if (opts.reminders) {
    const run = opts.reminders;
    await boss.work(REMINDERS_QUEUE, { pollingIntervalSeconds: 30 }, async () => run());
    await boss.schedule(REMINDERS_QUEUE, REMINDERS_CRON);
  }
}
