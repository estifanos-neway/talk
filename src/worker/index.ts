/**
 * Talk's background worker: `npm run worker` (in production, the "worker" container in infra/compose.yml).
 * Takes analysis jobs from the queue (pg-boss on PostgreSQL), runs each try in a child process with a time limit,
 * retries what failed on our side, runs the clean-up every 10 minutes and the daily reminders every 5. See docs/worker.md.
 *
 * Built into dist/worker.mjs by scripts/build-worker.mjs (part of `npm run build`). The same file is the child:
 * `node dist/worker.mjs --run-job <userId> <jobId>` runs one try and reports how it ended.
 */
import { PgBoss } from "pg-boss";
import { closeDb } from "@/lib/db";
import { bossOptions } from "@/lib/jobs/boss";
import { cleanUp } from "@/lib/jobs/cleanup";
import { QUEUES } from "@/lib/jobs/config";
import { isLearnerError } from "@/lib/jobs/errors";
import { runJob } from "@/lib/jobs/run";
import { forkExecutor, startWorking, type Outcome } from "@/lib/jobs/worker";
import { goalNoteAfterRecording, runReminders } from "@/lib/reminders/service";

/** How long a stop (deploy, restart) waits for running tries to finish before stopping them; they're tried again. */
const STOP_WAIT_MS = Number(process.env.WORKER_STOP_WAIT_MS) || 100_000;

async function child(userId: string, jobId: string) {
  let outcome: Outcome;
  try {
    await runJob(userId, jobId);
    outcome = { ok: true };
  } catch (err) {
    console.error(`Job ${jobId} failed:`, err);
    outcome = { ok: false, learner: isLearnerError(err), message: err instanceof Error ? err.message : String(err) };
  }
  await closeDb().catch(() => {});
  process.send!(outcome, () => process.exit(outcome.ok ? 0 : 1));
}

async function main() {
  const boss = new PgBoss(bossOptions("worker"));
  boss.on("error", (err) => console.error("Job queue error:", err));
  await boss.start();
  const execute = forkExecutor(process.argv[1]);
  await startWorking(
    boss,
    execute,
    async () => {
      const r = await cleanUp();
      if (Object.values(r).some(Boolean)) console.log("Clean-up:", JSON.stringify(r));
    },
    {
      reminders: async () => {
        const r = Object.values(await runReminders());
        // Counts only: who got what stays out of the log.
        if (r.length) console.log("Reminders:", JSON.stringify(Object.fromEntries([...new Set(r)].map((k) => [k, r.filter((x) => x === k).length]))));
      },
      afterDone: async (job) => job.sessionId && goalNoteAfterRecording(job.userId, job.sessionId),
    },
  );
  console.log(`Worker ready: ${Object.values(QUEUES).map((q) => `${q.name} x${q.concurrency()}`).join(", ")}.`);

  let stopping = false;
  const stop = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    console.log(`${signal}: finishing running work (up to ${STOP_WAIT_MS / 1000} s), taking no new jobs.`);
    const force = setTimeout(() => execute.stopAll(), STOP_WAIT_MS);
    try {
      await boss.stop({ graceful: true, timeout: STOP_WAIT_MS + 5000 });
    } finally {
      clearTimeout(force);
      execute.stopAll();
      await closeDb().catch(() => {});
      process.exit(0);
    }
  };
  process.on("SIGTERM", () => void stop("SIGTERM"));
  process.on("SIGINT", () => void stop("SIGINT"));
}

if (process.argv[2] === "--run-job") {
  void child(process.argv[3], process.argv[4]);
} else {
  main().catch((err) => {
    console.error("Worker failed to start:", err);
    process.exit(1);
  });
}
