import "server-only";
import { getAppState, setAppState } from "../db";

/**
 * When Talk invites a guest to create an account (approved 27 Nov, card 27B): after the first fix, after the first
 * full stop, then at most once a day after a later win (a stop finished, the daily goal met). Never in the middle of
 * a lesson, always closable. Signed-in people never see it. Remembered in app_state, so it moves with the guest.
 */

const KEY = "guest_invites";
/** "Once a day": at least this long between two invites after wins. */
const WIN_GAP_MS = 20 * 3600 * 1000;
/** The meetings tip comes back this long after it was closed. */
const TIP_GAP_MS = 3 * 24 * 3600 * 1000;

export type InviteMoment = "first-fix" | "stop" | "win";
export type InviteKind = "first-fix" | "first-stop" | "win";

export interface InviteLog {
  firstFix?: string;
  firstStop?: string;
  /** The last invite of any kind. */
  last?: string;
  /** When the meetings tip was last closed. */
  tipClosed?: string;
}

export async function inviteLog(userId: string): Promise<InviteLog> {
  const raw = await getAppState(userId, KEY);
  try {
    return raw ? (JSON.parse(raw) as InviteLog) : {};
  } catch {
    return {};
  }
}

/** Pure: which invite (if any) this moment earns, and the log after showing it. */
export function decideInvite(log: InviteLog, moment: InviteMoment, now: Date): { kind: InviteKind; log: InviteLog } | null {
  const at = now.toISOString();
  if (moment === "first-fix") return log.firstFix ? null : { kind: "first-fix", log: { ...log, firstFix: at, last: at } };
  if (moment === "stop" && !log.firstStop) return { kind: "first-stop", log: { ...log, firstStop: at, last: at } };
  const last = log.last ? Date.parse(log.last) : 0;
  if (now.getTime() - last < WIN_GAP_MS) return null;
  return { kind: "win", log: { ...log, last: at } };
}

/** For a guest at a good moment: the invite to show now (and it counts as shown), or null. */
export async function takeInvite(userId: string, isGuest: boolean, moment: InviteMoment, now = new Date()): Promise<InviteKind | null> {
  if (!isGuest) return null;
  const decided = decideInvite(await inviteLog(userId), moment, now);
  if (!decided) return null;
  await setAppState(userId, KEY, JSON.stringify(decided.log));
  return decided.kind;
}

/** Pure: the meetings tip shows now and then for guests (never with an invite on the same screen). */
export function tipDue(log: InviteLog, now: Date): boolean {
  return !log.tipClosed || now.getTime() - Date.parse(log.tipClosed) > TIP_GAP_MS;
}

export async function closeTip(userId: string, now = new Date()) {
  const log = await inviteLog(userId);
  await setAppState(userId, KEY, JSON.stringify({ ...log, tipClosed: now.toISOString() }));
}
