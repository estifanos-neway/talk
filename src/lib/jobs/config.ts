import { CALL_HOLD_HOURS } from "../legal/retention";

/**
 * The queues and their settings, shared by the site (which adds jobs) and the worker (which runs them).
 *
 * - "analysis": recordings and uploads. Most of a job is waiting on the speech service and the AI, so it runs
 *   ANALYSIS_CONCURRENCY at a time (3: each try is its own process of about 150 MB, see infra/README.md), and the rest
 *   wait in line. Short recordings go ahead of long meetings (priorityFor), so a lesson-sized recording never waits
 *   behind an hour of audio.
 * - "light": short AI calls, such as analysing a kept chapter answer. Never waits behind a long meeting.
 */
export const QUEUES = {
  analysis: { name: "analysis", concurrency: () => envInt("ANALYSIS_CONCURRENCY", 3) },
  light: { name: "light", concurrency: () => envInt("LIGHT_CONCURRENCY", 2) },
} as const;

export type QueueName = keyof typeof QUEUES;

/** Recordings up to this long (in seconds of work) go ahead of longer ones in the line. */
export const SHORT_JOB_SEC = 5 * 60;

/** pg-boss priority (higher goes first): short recordings before long meetings; same priority keeps queue order. */
export const priorityFor = (audioSec: number) => (audioSec <= SHORT_JOB_SEC ? 1 : 0);

/**
 * Account emails (the email check, password reset): the site queues them and the worker sends them one at a time,
 * a little apart, so a burst of sign-ups stays under Resend's rate and an email Resend refuses is tried again.
 */
export const EMAIL_QUEUE = "email";
/** Pause after each email: with the request itself, about 2 a second (Resend's default rate). */
export const emailGapMs = () => envInt("EMAIL_GAP_MS", 400);

/**
 * Call recordings from the desktop app wait this long after the call ends before they are checked, so their owner can
 * remove one they don't want included (Estifanos, 2026-12-07). Practice and dictation are never held. Test stacks set
 * TALK_MEETING_HOLD_SEC=0; scripts that need feedback at once send `start=now` with the upload.
 */
export function meetingHoldSec(): number {
  const n = Number(process.env.TALK_MEETING_HOLD_SEC);
  return process.env.TALK_MEETING_HOLD_SEC !== undefined && process.env.TALK_MEETING_HOLD_SEC !== "" && Number.isInteger(n) && n >= 0 ? n : CALL_HOLD_HOURS * 3600;
}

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
