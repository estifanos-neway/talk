import type { PgBoss } from "pg-boss";
import { CLEANUP_QUEUE, heartbeatSec, QUEUES, REMINDERS_QUEUE, retryDelaySec, RETRY_LIMIT } from "./config";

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
  await boss.createQueue(CLEANUP_QUEUE, { retryLimit: 0, expireInSeconds: 600, deleteAfterSeconds: 24 * 3600 });
  // No retries: a run that failed is simply followed by the next one 5 minutes later.
  await boss.createQueue(REMINDERS_QUEUE, { retryLimit: 0, expireInSeconds: 280, deleteAfterSeconds: 24 * 3600 });
}
