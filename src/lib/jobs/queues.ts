import type { PgBoss } from "pg-boss";
import { CLEANUP_QUEUE, EMAIL_QUEUE, heartbeatSec, QUEUES, REMINDERS_QUEUE, retryDelaySec, RETRY_LIMIT } from "./config";

/** Creates the queues if they don't exist yet (safe to repeat; the site and the worker both call it on start). */
export async function ensureQueues(boss: PgBoss) {
  const common = {
    retryLimit: RETRY_LIMIT,
    retryDelay: retryDelaySec(),
    retryBackoff: true,
    retryDelayMax: Math.max(120, retryDelaySec()),
    heartbeatSeconds: heartbeatSec(),
    // Finished jobs stay a week in pg-boss (analysis_jobs keeps the history for good).
    deleteAfterSeconds: 7 * 24 * 3600,
  };
  for (const q of Object.values(QUEUES)) await boss.createQueue(q.name, common);
  // The payload holds the email's one-time link, so it goes an hour after it was sent (or gave up).
  await boss.createQueue(EMAIL_QUEUE, { retryLimit: 5, retryDelay: 20, retryBackoff: true, retryDelayMax: 300, expireInSeconds: 120, deleteAfterSeconds: 3600 });
  await boss.createQueue(CLEANUP_QUEUE, { retryLimit: 0, expireInSeconds: 600, deleteAfterSeconds: 24 * 3600 });
  // No retries: a run that failed is simply followed by the next one 5 minutes later.
  await boss.createQueue(REMINDERS_QUEUE, { retryLimit: 0, expireInSeconds: 280, deleteAfterSeconds: 24 * 3600 });
}
