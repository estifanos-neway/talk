/**
 * Talk's background worker: `npm run worker` (in production, the "worker" container in infra/compose.yml).
 * Takes analysis jobs from the queue (pg-boss on PostgreSQL), runs each try in a child process with a time limit,
 * retries what failed on our side, runs the clean-up every 10 minutes and the daily reminders every 5. See docs/worker.md.
 *
 * Built into dist/worker.mjs by scripts/build-worker.mjs (part of `npm run build`). The same file is the child:
 * `node dist/worker.mjs --run-job <userId> <jobId>` runs one try and reports how it ended.
 */
import { PgBoss } from "pg-boss";
import { sendEmail } from "@/lib/accounts/email";
import { billingEnabled, createTesterCode, ensureStripeSetup, liveMode } from "@/lib/billing/stripe";
import { closeDb } from "@/lib/db";
import { bossOptions } from "@/lib/jobs/boss";
import { cleanUp } from "@/lib/jobs/cleanup";
import { QUEUES } from "@/lib/jobs/config";
import { isLearnerError } from "@/lib/jobs/errors";
import { overview } from "@/lib/limits";
import { sendReopenNotes } from "@/lib/limits/reopen";
import { runJob } from "@/lib/jobs/run";
import { forkExecutor, startWorking, type Outcome } from "@/lib/jobs/worker";
import { feedbackNoteAfterRecording, sendWaitingFeedback } from "@/lib/reminders/feedback";
import { goalNoteAfterRecording, runReminders, siteUrl } from "@/lib/reminders/service";
import { startStandIns } from "@/lib/standins";

startStandIns();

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
      // Spending warnings to the owner (docs/limits.md). The health page looks too; whoever sees it first sends it.
      await overview(new Date(), true).catch((err) => console.error("[limits] spending not checked:", (err as Error).message));
      const told = await sendReopenNotes(sendEmail, siteUrl()).catch((err) => (console.error("[reopen] failed:", (err as Error).message), 0));
      if (told) console.log(`[reopen] told ${told} that free recordings are open again.`);
    },
    {
      reminders: async () => {
        // First, so a note that waited for the morning is the day's one email.
        const waited = await sendWaitingFeedback(new Date(), sendEmail);
        if (waited) console.log(`[feedback-email] sent ${waited} that waited for the morning.`);
        const r = Object.values(await runReminders());
        // Counts only: who got what stays out of the log.
        if (r.length) console.log("Reminders:", JSON.stringify(Object.fromEntries([...new Set(r)].map((k) => [k, r.filter((x) => x === k).length]))));
      },
      afterDone: async (job) => {
        if (!job.sessionId) return;
        await goalNoteAfterRecording(job.userId, job.sessionId).catch((err) => console.error("[reminder] goal note not sent:", (err as Error).message));
        // "Your feedback is ready" for recordings from the desktop app (TAL-78): at most one email a day. A file
        // uploaded on the site is another kind of job: that learner is there, watching it being checked.
        if (job.kind !== "recording") return;
        const note = await feedbackNoteAfterRecording(job.userId, job.sessionId, new Date(), sendEmail).catch((err) => {
          console.error("[feedback-email] not sent:", (err as Error).message);
          return "failed";
        });
        if (note === "sent") console.log("[feedback-email] sent one.");
      },
      sendEmail,
    },
  );
  if (billingEnabled() && process.env.TALK_STRIPE_AUTO_SETUP !== "0") void stripeSetup();
  console.log(`Worker ready: ${Object.values(QUEUES).map((q) => `${q.name} x${q.concurrency()}`).join(", ")}, email x1.`);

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

/**
 * Makes sure Stripe has Talk's prices, portal setup and webhook endpoint (src/lib/billing/stripe.ts). Runs when the
 * worker starts, so putting a new STRIPE_SECRET_KEY on the server (test or live) is the whole setup. Never fatal.
 */
async function stripeSetup(): Promise<boolean> {
  try {
    for (const line of await ensureStripeSetup()) console.log(`[billing] ${line}`);
    return true;
  } catch (err) {
    console.error("[billing] Stripe setup failed:", (err as Error).message);
    return false;
  }
}

if (process.argv[2] === "--run-job") {
  void child(process.argv[3], process.argv[4]);
} else if (process.argv[2] === "--stripe-setup") {
  // `node dist/worker.mjs --stripe-setup`: the same setup by hand, printing what it found or made (no keys).
  void stripeSetup().then((ok) => closeDb().finally(() => process.exit(ok ? 0 : 1)));
} else if (process.argv[2] === "--tester-code") {
  // `node dist/worker.mjs --tester-code TESTERS1 10 2027-02-01 [--live]`: Pro free for three months (docs/billing.md).
  const [code, uses, expires] = process.argv.slice(3);
  createTesterCode({ code: code ?? "", uses: Number(uses), expires: new Date(expires ?? ""), allowLive: process.argv.includes("--live") }).then(
    (made) => console.log(`[billing] code ${made} (${liveMode() ? "live" : "test"} mode): Pro free for 3 months, ${uses} people, until ${expires}`),
    (err) => {
      console.error("[billing] no code made:", (err as Error).message);
      process.exitCode = 1;
    },
  );
} else {
  main().catch((err) => {
    console.error("Worker failed to start:", err);
    process.exit(1);
  });
}
