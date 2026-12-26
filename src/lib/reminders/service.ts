import "server-only";
import { randomBytes } from "node:crypto";
import {
  claimAppState,
  claimReminderDay,
  clearAppState,
  deletePushSubscription,
  emailOf,
  getAppState,
  getReminder,
  getSession,
  setAppState,
  listPractice,
  listPushSubscriptions,
  onlyRecordsOutside,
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
import { refusalNow } from "../limits";
import { DAILY_UNANSWERED, WEEKLY_UNANSWERED, dueDay, isMinuteOfDay, justJoined, parseUnanswered, quietReason, stayingAway, usualMinute } from "./schedule";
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
/**
 * app_state key: the local day of the last email Talk sent unasked. The reminder and the emails in ./feedback.ts all
 * claim it before sending, so a learner gets at most one of them a day.
 */
export const EMAIL_DAY = "feedback_email_day";
/** app_state key: the last day it was the reminder that took it. Feedback ready later that day waits for the morning. */
export const REMINDER_EMAIL_DAY = "reminder_email_day";

/** app_state key: the reminders sent since this learner last opened Talk (Unanswered in ./schedule.ts). */
const UNANSWERED = "reminders_unanswered";
/** They opened Talk, so the reminder is daily again. Called for every page (src/lib/current-user.ts); no visit is stored. */
export const cameBack = (userId: string) => clearAppState(userId, UNANSWERED);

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

/**
 * What happened to a reminder that was due. "new": they signed up a moment ago. "limit": they couldn't practise now
 * (out of minutes, or free checks paused). "emailed": another email from Talk already went out today.
 * "away": they haven't opened Talk for a while, so it's weekly now, or over.
 */
export type ReminderOutcome = "push" | "email" | "met" | "rest" | "new" | "limit" | "emailed" | "away" | "undeliverable";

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
      if (justJoined(r.since, now)) {
        out[r.userId] = "new";
        continue;
      }
      const status = await getGoalStatus(r.userId, now);
      const quiet = quietReason(status) ?? ((await refusalNow(r.userId, null, now)) ? "limit" : null);
      if (quiet) {
        out[r.userId] = quiet;
        continue;
      }
      const unanswered = parseUnanswered(await getAppState(r.userId, UNANSWERED));
      if (stayingAway(unanswered, day)) {
        out[r.userId] = "away";
        continue;
      }
      const count = (unanswered?.count ?? 0) + 1;
      const [{ stop }, row, outside] = await Promise.all([getPathView(r.userId).then(continueTarget), getReminder(r.userId), onlyRecordsOutside(r.userId)]);
      // `sent` was counted up by the claim; the one before it picks today's wording.
      const notice = reminderText(stop, status, (row?.sent ?? 1) - 1, { outside, last: count === DAILY_UNANSWERED + WEEKLY_UNANSWERED });
      const outcome = await deliver(r.userId, r.channel, notice, "talk-reminder", row?.token ?? "", day, senders);
      out[r.userId] = outcome;
      if (outcome === "push" || outcome === "email") await setAppState(r.userId, UNANSWERED, `${count} ${day}`);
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

async function deliver(userId: string, channel: ReminderChannel, notice: Notice, tag: string, token: string, day: string, senders: Senders): Promise<ReminderOutcome> {
  if (channel === "push" && vapidPublicKey()) {
    let any = false;
    for (const s of await listPushSubscriptions(userId)) any = (await pushOne(userId, s, { ...notice, url: `${siteUrl()}${CONTINUE_PATH}`, tag }, senders)) || any;
    if (any) return "push";
  }
  // Email: the chosen way, or the fallback when no browser can show a notification any more.
  const to = await emailOf(userId);
  if (!to) return "undeliverable";
  // One email a day at most: the feedback note already brought them something to open.
  if (!(await claimAppState(userId, EMAIL_DAY, day))) return "emailed";
  await setAppState(userId, REMINDER_EMAIL_DAY, day);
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
