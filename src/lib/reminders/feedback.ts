import "server-only";
import { randomBytes } from "node:crypto";
import { claimAppState, emailOf, getAppState, getSession, reminderToken } from "../db";
import type { Email } from "../accounts/email";
import { dayKey } from "../goal/daily";
import { timeZoneOf } from "../goal/service";
import { FEEDBACK_EMAIL_FOOTER, FEEDBACK_UNSUBSCRIBE } from "../legal/consent";
import { FEEDBACK_EMAIL, oneClickUrl, siteUrl, unsubscribeUrl } from "./service";

/**
 * The feedback note (TAL-78): an email when Talk has checked something recorded outside the site (desktop dictation
 * or a call), so a learner who set up the desktop app and forgot about it hears that there is feedback waiting.
 * Estifanos used the app for 9 days and heard nothing until a cost alert. Rules:
 * - accounts only (guests have no address), and only for recordings from the desktop app;
 * - at most one a day, and none at night in the learner's time zone (the next recording in the day sends it);
 * - "Stop these emails" in every one, the same one-step link as the daily reminder, which turns both off.
 */

/** app_state key: the day the last note went out (FEEDBACK_EMAIL, in ./service, is "off" once they stopped them). */
export const FEEDBACK_EMAIL_DAY = "feedback_email_day";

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

export type FeedbackNoteOutcome = "sent" | "not-outside" | "no-email" | "off" | "night" | "already-today";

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
  const tz = await timeZoneOf(userId);
  const hour = localHour(now, tz);
  if (hour < FIRST_HOUR || hour > LAST_HOUR) return "night";
  // Claimed before sending: whatever happens next, at most one note a day.
  if (!(await claimAppState(userId, FEEDBACK_EMAIL_DAY, dayKey(now, tz)))) return "already-today";
  const token = await reminderToken(userId, { minuteOfDay: 19 * 60, channel: "email" }, () => randomBytes(24).toString("base64url"));
  const notice = feedbackNoteText({ source: session.source, durationSec: session.durationSec, summary: session.report?.coach?.summary ?? null });
  await send(feedbackEmail(to, notice, session.id, token));
  return "sent";
}

export function feedbackEmail(to: string, notice: { title: string; body: string }, sessionId: string, token: string): Email {
  return {
    to,
    subject: notice.title,
    text: notice.body,
    link: { label: "See your feedback", url: `${siteUrl()}/sessions/${encodeURIComponent(sessionId)}?from=email` },
    footer: { text: FEEDBACK_EMAIL_FOOTER, link: { label: FEEDBACK_UNSUBSCRIBE, url: unsubscribeUrl(token) } },
    headers: { "List-Unsubscribe": `<${oneClickUrl(token)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
