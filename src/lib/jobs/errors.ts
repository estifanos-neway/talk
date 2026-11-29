/**
 * A failure that is about the recording itself (no speech, too short...), with a message for the learner. These are
 * never retried: trying again would give the same answer. Every other error is treated as ours (a service down, a
 * crash) and retried, and only after the last try is the learner told, in plain words, that it wasn't their fault.
 */
export class LearnerError extends Error {
  readonly learner = true;
}

export const isLearnerError = (err: unknown): err is LearnerError => err instanceof Error && (err as { learner?: unknown }).learner === true;

/** The site couldn't hand the recording to the worker (the database or queue is down). */
export const QUEUE_DOWN = "Talk couldn't take this recording right now because of a problem on our side. Please try again in a minute.";

export const MESSAGES = {
  /** After the last try failed on our side. */
  ours: "We couldn't finish checking this recording because of a problem on our side, not anything you did. Please try again in a few minutes.",
  /** A try ran past its time limit. */
  tooLong: "Checking this recording took far longer than it should, so we stopped. Please try again, or try a shorter recording.",
  /** The audio waited more than 24 hours (deleted, as the privacy policy promises). */
  expired: "This recording waited too long to be checked, so its audio was deleted. Please record it again.",
  /** A recording left "processing" by an older version or a crash. */
  interrupted: "Checking this recording was interrupted. Please record it again.",
} as const;
