import "server-only";
import { randomBytes } from "node:crypto";
import {
  claimReminderDay,
  deletePushSubscription,
  emailOf,
  getAppState,
  getReminder,
  getSession,
  setAppState,
  listPractice,
  listPushSubscriptions,
  reminderUserByToken,
  remindersOn,
  saveReminder,
  type ReminderChannel,
} from "../db";
import { sendEmail as sendEmailNow, type Email } from "../accounts/email";
import { getGoalStatus, timeZoneOf } from "../goal/service";
import { continueTarget } from "../curriculum/continue";
import { getPathView } from "../curriculum/service";
import { REMINDER_EMAIL_FOOTER, REMINDER_UNSUBSCRIBE } from "../legal/consent";
import { sendPush as sendPushNow, vapidPublicKey, type PushMessage, type PushResult } from "./push";
import { dueDay, isMinuteOfDay, quietReason, usualMinute } from "./schedule";
import { goalNoteText, reminderText, type Notice } from "./wording";

/**
 * The daily reminder: settings (on, time, way) and sending. The worker calls runReminders every 5 minutes and
 * goalNoteAfterRecording when a recording is done. Rules for when it stays quiet are in ./schedule.ts, the words in
 * ./wording.ts. See docs/reminders.md.
 */

/** The site's public address for links in emails and notifications. */
export const siteUrl = () => (process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
/** Where every reminder opens: Talk, straight on Continue (src/app/continue). */
export const CONTINUE_PATH = "/continue?from=reminder";
/** The page behind "Stop these reminders" in every reminder email. */
export const unsubscribeUrl = (token: string) => `${siteUrl()}/reminders/off?t=${encodeURIComponent(token)}`;
/** The address mail apps POST to from their own unsubscribe button (RFC 8058). */
export const oneClickUrl = (token: string) => `${siteUrl()}/api/reminders/off?t=${encodeURIComponent(token)}`;

export interface ReminderSettings {
  enabled: boolean;
  minuteOfDay: number;
  channel: ReminderChannel;
  /** Ways this learner can get it: notifications need VAPID keys on the server, email needs an account. */
  canPush: boolean;
  canEmail: boolean;
  email: string | null;
  timeZone: string;
}

export async function getReminderSettings(userId: string): Promise<ReminderSettings> {
  const [row, email, timeZone] = await Promise.all([getReminder(userId), emailOf(userId), timeZoneOf(userId)]);
  const canPush = vapidPublicKey() !== null;
  const minuteOfDay = row?.minuteOfDay ?? usualMinute(await listPractice(userId, new Date(Date.now() - 30 * 86_400_000)), timeZone);
  return { enabled: row?.enabled ?? false, minuteOfDay, channel: row?.channel ?? (canPush ? "push" : "email"), canPush, canEmail: email !== null, email, timeZone };
}

/** app_state key: "off" once the learner stopped the "Your feedback is ready" emails (./feedback.ts). */
export const FEEDBACK_EMAIL = "feedback_email";

/** Turns the reminder off from an email's link, without signing in. False when the link is not (or no longer) valid. */
export async function turnOffByToken(token: string): Promise<boolean> {
  const userId = await reminderUserByToken(token);
  if (!userId) return false;
  const row = await getReminder(userId);
  if (row) await saveReminder(userId, { enabled: false, minuteOfDay: row.minuteOfDay, channel: row.channel }, () => row.token);
  // The same link stops the feedback emails too: one "stop" is enough for everything Talk sends unasked.
  await setAppState(userId, FEEDBACK_EMAIL, "off");
  return true;
}

export async function setReminder(userId: string, r: { enabled: boolean; minuteOfDay: number; channel: ReminderChannel }) {
  if (!isMinuteOfDay(r.minuteOfDay)) throw new Error("Pick a time on the half hour.");
  if (r.channel !== "push" && r.channel !== "email") throw new Error("Pick a notification or an email.");
  if (r.enabled && r.channel === "email" && !(await emailOf(userId))) throw new Error("Make an account to get the reminder by email.");
  await saveReminder(userId, r, () => randomBytes(24).toString("base64url"));
  // Turning the reminder on in Settings also brings back the feedback emails an email's "Stop" link switched off.
  if (r.enabled) await setAppState(userId, FEEDBACK_EMAIL, "on");
}

/** How a reminder reaches someone. Replaceable in tests. */
export interface Senders {
  push: (sub: { endpoint: string; p256dh: string; auth: string }, msg: PushMessage) => Promise<PushResult>;
  email: (email: Email) => Promise<void>;
}
const realSenders: Senders = { push: sendPushNow, email: sendEmailNow };

export type ReminderOutcome = "push" | "email" | "met" | "rest" | "undeliverable";

/** Sends whatever reminders are due now. Returns what happened for each learner who was due, for the log and tests. */
export async function runReminders(now = new Date(), senders: Senders = realSenders): Promise<Record<string, ReminderOutcome>> {
  const out: Record<string, ReminderOutcome> = {};
  for (const r of await remindersOn()) {
    const tz = r.timeZone ?? "UTC";
    const day = dueDay(r, tz, now);
    if (!day) continue;
    try {
      // Claimed first: whatever happens next, this learner hears from Talk at most once today.
      if (!(await claimReminderDay(r.userId, day, "reminder"))) continue;
      const status = await getGoalStatus(r.userId, now);
      const quiet = quietReason(status);
      if (quiet) {
        out[r.userId] = quiet;
        continue;
      }
      const [{ stop }, row] = await Promise.all([getPathView(r.userId).then(continueTarget), getReminder(r.userId)]);
      // `sent` was counted up by the claim; the one before it picks today's wording.
      const notice = reminderText(stop, status, (row?.sent ?? 1) - 1);
      out[r.userId] = await deliver(r.userId, r.channel, notice, "talk-reminder", row?.token ?? "", senders);
    } catch (err) {
      console.error(`[reminder] couldn't send ${r.userId}'s reminder:`, err);
      out[r.userId] = "undeliverable";
    }
  }
  return out;
}

/**
 * The short "goal done" note, when a recording just met today's goal. Only for talks recorded in the desktop app
 * (dictation), where the learner isn't looking at Talk; on the web the goal moment shows on Today instead. Only as a
 * notification (an email for it would be one too many), only when the reminder is on, once a day, and not when
 * Today already showed the moment.
 */
export async function goalNoteAfterRecording(userId: string, sessionId: string, now = new Date(), senders: Senders = realSenders): Promise<boolean> {
  const row = await getReminder(userId);
  if (!row?.enabled || row.channel !== "push") return false;
  const session = await getSession(userId, sessionId);
  if (session?.source !== "dictation" || session.status !== "done") return false;
  const status = await getGoalStatus(userId, now);
  if (!status.met || (await getAppState(userId, "daily_goal_celebrated")) === status.day) return false;
  if (!(await claimReminderDay(userId, status.day, "note"))) return false;
  const subs = await listPushSubscriptions(userId);
  const msg = { ...goalNoteText(status), url: `${siteUrl()}/`, tag: "talk-goal" };
  let any = false;
  for (const s of subs) any = (await pushOne(userId, s, msg, senders)) || any;
  return any;
}

async function pushOne(userId: string, sub: { endpoint: string; p256dh: string; auth: string }, msg: PushMessage, senders: Senders): Promise<boolean> {
  const result = await senders.push(sub, msg);
  if (result === "gone") await deletePushSubscription(userId, sub.endpoint);
  return result === "sent";
}

async function deliver(userId: string, channel: ReminderChannel, notice: Notice, tag: string, token: string, senders: Senders): Promise<ReminderOutcome> {
  if (channel === "push" && vapidPublicKey()) {
    let any = false;
    for (const s of await listPushSubscriptions(userId)) any = (await pushOne(userId, s, { ...notice, url: `${siteUrl()}${CONTINUE_PATH}`, tag }, senders)) || any;
    if (any) return "push";
  }
  // Email: the chosen way, or the fallback when no browser can show a notification any more.
  const to = await emailOf(userId);
  if (!to) return "undeliverable";
  await senders.email(reminderEmail(to, notice, token));
  return "email";
}

export function reminderEmail(to: string, notice: Notice, token: string): Email {
  const off = unsubscribeUrl(token);
  return {
    to,
    subject: notice.title,
    text: notice.body,
    link: { label: "Continue", url: `${siteUrl()}${CONTINUE_PATH}` },
    footer: { text: REMINDER_EMAIL_FOOTER, link: { label: REMINDER_UNSUBSCRIBE, url: off } },
    // One-click unsubscribe from the mail app's own button (RFC 8058): a POST there turns it off.
    headers: { "List-Unsubscribe": `<${oneClickUrl(token)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
