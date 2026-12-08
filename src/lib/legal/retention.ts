/**
 * How long Talk keeps each kind of data. The privacy policy prints these numbers and the clean-up job enforces
 * them (Linear TAL-14), so they can never disagree. Changing a number changes what people were promised: bump
 * POLICY_VERSION in ./site.ts and tell people before making anything shorter-lived data longer-lived.
 *
 * The same numbers apply to people with and without an account. Nothing is deleted just because someone has no
 * account, and nothing here deletes an account for being quiet.
 */
export const RETENTION = {
  /**
   * The full audio of a recording (a meeting, an upload, a practice talk): deleted as soon as it has been analysed,
   * and after this many hours at the latest (for example when an upload waits for the person to pick their voice).
   * The call audio with other people's voices is never kept beyond this.
   */
  fullAudioHours: 24,
  /** Short clips of the person's own voice, cut from a recording so they can hear themselves. */
  voiceClipDays: 90,
  /** A recording's transcript, scores and feedback, counted from the day it was recorded. */
  transcriptDays: 365,
  /** Server logs and error records, which can hold an account id or an IP address. */
  logDays: 30,
  /** Every backup is gone this many days after it was made, so deleted data leaves the backups within this time. */
  backupDays: 35,
  /** A request sent by email (delete, download, correct) is answered and done within this many days. */
  requestDays: 30,
} as const;

/**
 * A call recording from the desktop app waits this long before it is checked, so the person can remove it first
 * (nothing checked, nothing sent on, no minutes used). Enforced by meetingHoldSec in src/lib/jobs/config.ts.
 */
export const CALL_HOLD_HOURS = 1;

/**
 * What is kept until the person removes it or deletes their account (no timer):
 * - the account itself (email, name, sign-in method, plan), or the guest profile for someone without an account
 * - level, path progress, minutes spoken, goals and scores as numbers, with no words from a recording
 * - the voice fingerprint, which the person can forget on its own at any time
 * - recordings the person chose to keep (see keptRecordings)
 */
export const KEPT_UNTIL_DELETED = ["account", "progress", "voiceFingerprint", "keptRecordings"] as const;

/**
 * A person can mark a recording "Keep". A kept recording's clips, transcript, scores and feedback are not removed
 * by the timers above until the person un-keeps it, deletes it, or deletes their account. Its full audio is still
 * deleted after analysis like any other.
 */
export const KEEP_EXEMPTS = ["voiceClipDays", "transcriptDays"] as const;

/** "90 days", "1 year", "24 hours": how the pages say a length of time. */
export function days(n: number): string {
  if (n % 365 === 0) return n === 365 ? "1 year" : `${n / 365} years`;
  return n === 1 ? "1 day" : `${n} days`;
}
export const hours = (n: number): string => (n === 1 ? "1 hour" : `${n} hours`);

/** True when something made at `madeAt` has passed its limit of `limitDays` and must be removed. */
export function isExpired(madeAt: Date, limitDays: number, now: Date = new Date()): boolean {
  return now.getTime() - madeAt.getTime() > limitDays * 24 * 60 * 60 * 1000;
}
