/**
 * The queues and their settings, shared by the site (which adds jobs) and the worker (which runs them).
 *
 * - "analysis": recordings and uploads. Heavy (speech services, voice splitting, an AI call), so it runs
 *   ANALYSIS_CONCURRENCY at a time (1 on the shared server; raise it on Talk's own server) and the rest wait in order.
 * - "light": short AI calls, such as analysing a kept chapter answer. Never waits behind a long meeting.
 */
export const QUEUES = {
  analysis: { name: "analysis", concurrency: () => envInt("ANALYSIS_CONCURRENCY", 1) },
  light: { name: "light", concurrency: () => envInt("LIGHT_CONCURRENCY", 2) },
} as const;

export type QueueName = keyof typeof QUEUES;

/** Cron for the clean-up: every 10 minutes. */
export const CLEANUP_CRON = "*/10 * * * *";
export const CLEANUP_QUEUE = "cleanup";

/** Cron for the daily reminders (src/lib/reminders): every 5 minutes, so one comes within 5 minutes of its time. */
export const REMINDERS_CRON = "*/5 * * * *";
export const REMINDERS_QUEUE = "reminders";

/** Audio waiting for analysis is deleted after this long at the latest (the privacy policy's "24 hours at most"). */
export const QUEUED_AUDIO_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Tries in all: the first, plus retries after a short pause (30 s, then about a minute) for errors on our side. */
export const RETRY_LIMIT = 2;
export const retryDelaySec = () => envInt("JOB_RETRY_DELAY_SEC", 30);

/**
 * How long one try may run before it's stopped: a generous margin over what the audio should need
 * (5 minutes, plus 1.5 times the audio's length), and at most 4 hours. Short AI calls get 3 minutes.
 */
export function timeLimitSec(queue: QueueName, audioSec: number): number {
  if (queue === "light") return 180;
  return Math.min(4 * 3600, Math.round(300 + 1.5 * audioSec));
}

/** If the worker stops answering for this long (crash, restart), its job goes back on the queue (pg-boss minimum: 10). */
export const heartbeatSec = () => Math.max(10, envInt("JOB_HEARTBEAT_SEC", 30));

function envInt(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}
