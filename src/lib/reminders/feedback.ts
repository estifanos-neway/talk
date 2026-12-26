import "server-only";
import { randomBytes } from "node:crypto";
import { claimAppState, dropAppState, emailOf, getAppState, getSession, listAppState, reminderToken, setAppState } from "../db";
import type { Email } from "../accounts/email";
import { dayKey } from "../goal/daily";
import { timeZoneOf } from "../goal/service";
import { FEEDBACK_EMAIL_FOOTER, FEEDBACK_UNSUBSCRIBE } from "../legal/consent";
import type { MinutesStatus } from "../limits";
import { minutesMessage } from "../limits/messages";
import { RECORDINGS_SEEN_KEY } from "../recordings-seen";
import { FEEDBACK_EMAIL, EMAIL_DAY, oneClickUrl, REMINDER_EMAIL_DAY, siteUrl, unsubscribeUrl } from "./service";

/**
 * The feedback note (TAL-78): an email when Talk has checked something recorded outside the site (desktop dictation
 * or a call), so a learner who set up the desktop app and forgot about it hears that there is feedback waiting.
 * Estifanos used the app for 9 days and heard nothing until a cost alert. Rules:
 * - accounts only (guests have no address), and only for recordings from the desktop app;
 * - at most one a day, counting the daily reminder's email, and none at night in the learner's time zone. Feedback that
 *   is ready at such a time waits for the next morning (sendWaitingFeedback), unless they have looked by then;
 * - "Stop these emails" in every one, the same one-step link as the daily reminder, which turns both off.
 */

/** app_state key: the recording whose note waits for the morning. */
const WAITING = "feedback_email_waiting";
/** app_state key: the month of minutes (when it ends) the "minutes are used" email went out for. */
const MINUTES_EMAIL = "minutes_email";

/** Local hours when a note may go out: from 8 in the morning until 10 at night. */
const FIRST_HOUR = 8;
const LAST_HOUR = 21;

const OUTSIDE_SOURCES = new Set(["dictation", "meeting"]);

export function localHour(at: Date, timeZone: string): number {
  try {
    const h = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(at);
    return Number(h);
  } catch {
    return at.getUTCHours();
  }
}

/** The words of the note. Pure, for tests. */
export function feedbackNoteText(s: { source: string; durationSec: number | null; summary: string | null }): { title: string; body: string } {
  const what = s.source === "meeting" ? "your call" : "what you said while dictating";
  const mins = s.durationSec ? Math.max(1, Math.round(s.durationSec / 60)) : null;
  const lead = `Talk listened to ${what}${mins ? ` (${mins} min)` : ""} and your feedback is ready.`;
  const summary = s.summary?.trim();
  return {
    title: "Your feedback is ready",
    body: summary ? `${lead}\n\n${summary}\n\nSee what went well and the one thing to work on next.` : `${lead} See what went well and the one thing to work on next.`,
  };
}

export type FeedbackNoteOutcome = "sent" | "not-outside" | "no-email" | "off" | "night" | "reminded-today" | "already-today";

/** Called by the worker after a recording's job finished well. Never throws past the caller's catch. */
export async function feedbackNoteAfterRecording(
  userId: string,
  sessionId: string,
  now = new Date(),
  send: (email: Email) => Promise<void>,
): Promise<FeedbackNoteOutcome> {
  const session = await getSession(userId, sessionId);
  if (!session || session.status !== "done" || !OUTSIDE_SOURCES.has(session.source)) return "not-outside";
  const to = await emailOf(userId);
  if (!to) return "no-email";
  if ((await getAppState(userId, FEEDBACK_EMAIL)) === "off") return "off";
  const { night, reminded, day } = await today(userId, now);
  if (night || reminded) {
    await setAppState(userId, WAITING, sessionId);
    return night ? "night" : "reminded-today";
  }
  // Claimed before sending: whatever happens next, at most one email a day.
  if (!(await claimAppState(userId, EMAIL_DAY, day))) return "already-today";
  const token = await reminderToken(userId, { minuteOfDay: 19 * 60, channel: "email" }, () => randomBytes(24).toString("base64url"));
  const notice = feedbackNoteText({ source: session.source, durationSec: session.durationSec, summary: session.report?.coach?.summary ?? null });
  await send(feedbackEmail(to, notice, session.id, token));
  return "sent";
}

/** The learner's day: whether it's night there, and whether today's reminder already went out by email. */
async function today(userId: string, now: Date): Promise<{ night: boolean; reminded: boolean; day: string }> {
  const [tz, reminderDay] = await Promise.all([timeZoneOf(userId), getAppState(userId, REMINDER_EMAIL_DAY)]);
  const day = dayKey(now, tz);
  const hour = localHour(now, tz);
  return { night: hour < FIRST_HOUR || hour > LAST_HOUR, reminded: reminderDay === day, day };
}

/** The notes that waited for the morning. The worker calls it with the reminders, every 5 minutes. Returns how many went. */
export async function sendWaitingFeedback(now: Date, send: (email: Email) => Promise<void>): Promise<number> {
  let sent = 0;
  for (const { userId, value: sessionId } of await listAppState(WAITING)) {
    try {
      const { night, reminded } = await today(userId, now);
      if (night || reminded) continue;
      await dropAppState(userId, WAITING, sessionId);
      const [session, seen] = await Promise.all([getSession(userId, sessionId), getAppState(userId, RECORDINGS_SEEN_KEY)]);
      if (!session || (seen && seen > session.createdAt)) continue; // removed, or they have been to their recordings since
      if ((await feedbackNoteAfterRecording(userId, sessionId, now, send)) === "sent") sent++;
    } catch (err) {
      console.error("[feedback-email] a waiting one was not sent:", (err as Error).message);
    }
  }
  return sent;
}

/**
 * The desktop app sent a recording, but the learner's minutes are used, so it wasn't checked. They may not open Talk
 * for weeks and the app shows nothing, so one email a month of minutes says so. It follows the same rules as the
 * feedback note; when it can't go now, the next refused recording tries again.
 */
export async function minutesUsedNote(userId: string, status: MinutesStatus, now: Date, send: (email: Email) => Promise<void>): Promise<boolean> {
  if (status.plan !== "free" && status.plan !== "pro") return false;
  const to = await emailOf(userId);
  if (!to || (await getAppState(userId, FEEDBACK_EMAIL)) === "off") return false;
  const period = status.renews ?? "none";
  if ((await getAppState(userId, MINUTES_EMAIL)) === period) return false;
  const { night, reminded, day } = await today(userId, now);
  if (night || reminded || !(await claimAppState(userId, EMAIL_DAY, day))) return false;
  if (!(await claimAppState(userId, MINUTES_EMAIL, period))) return false;
  const token = await reminderToken(userId, { minuteOfDay: 19 * 60, channel: "email" }, () => randomBytes(24).toString("base64url"));
  const { message } = minutesMessage({ plan: status.plan, seconds: status.planSec, start: now, renews: status.renews ? new Date(status.renews) : null, firstMonth: status.firstMonth });
  await send({
    ...withStop(to, token),
    subject: "Your minutes for this month are used",
    text: `Talk couldn't check your latest recording from the desktop app, and it wasn't kept.\n\n${message}\n\nEverything you've done so far is still in Talk.`,
    link: { label: "See plans", url: `${siteUrl()}/pricing` },
  });
  return true;
}

/** Every email here ends the same way: why they get it, and the one-step stop link. */
const withStop = (to: string, token: string): Pick<Email, "to" | "footer" | "headers"> => ({
  to,
  footer: { text: FEEDBACK_EMAIL_FOOTER, link: { label: FEEDBACK_UNSUBSCRIBE, url: unsubscribeUrl(token) } },
  headers: { "List-Unsubscribe": `<${oneClickUrl(token)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
});

export function feedbackEmail(to: string, notice: { title: string; body: string }, sessionId: string, token: string): Email {
  return {
    ...withStop(to, token),
    subject: notice.title,
    text: notice.body,
    link: { label: "See your feedback", url: `${siteUrl()}/sessions/${encodeURIComponent(sessionId)}?from=email` },
  };
}
