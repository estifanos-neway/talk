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

/** A lesson try or a chapter while the AI or speech service refuses every request (see OUTAGE below). */
export const PAUSED = {
  attempt: "Scoring is paused on our side for a little while, not because of anything you did. This try wasn't counted. Please try again later.",
  chapter: "This chapter's exercises can't be made right now because of a problem on our side, not anything you did. We've been told and are fixing it. Please come back later.",
} as const;

/** Whether a recording's error is one of ours (above), not something about the recording itself. */
export const isOurFailure = (error: string | null | undefined) => !!error && (Object.values(MESSAGES) as string[]).includes(error);

/**
 * The AI or speech service refuses every request until someone fixes the account: no credits, quota used up, a key
 * that no longer works. Trying again in a minute gives the same answer, so such jobs are paused (audio kept) and
 * picked up again later instead of failing (src/lib/jobs/worker.ts). Matched on the provider's own words.
 */
const OUTAGE = [
  /insufficient_quota/i,
  /no credits remaining/i,
  /exceeded your current quota/i,
  /billing (hard )?limit/i,
  /incorrect api key/i,
  /invalid[_ ]api[_ ]key/i,
  /account is not active/i,
  /\b(401|403)\b.*(azure|speech|subscription|quota)/i,
  /(azure|speech|subscription).*\b(401|403)\b/i,
  /quota (has been )?exceeded/i,
];

/** Which provider a paused job is waiting for, from its error (for the owner's alert). */
export function providerOutage(message: string): "openai" | "azure" | null {
  if (!OUTAGE.some((r) => r.test(message))) return null;
  return /azure|speech|subscription/i.test(message) && !/openai|platform\.openai/i.test(message) ? "azure" : "openai";
}
