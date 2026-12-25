import { execFileSync } from "node:child_process";
import path from "node:path";
import postgres from "postgres";

/** Controls for the stand-in server and the test stack (e2e/standins/server.mjs, scripts/e2e-stack.mjs). */
export const SITE = process.env.E2E_BASE_URL || "http://127.0.0.1:3200";
export const STANDINS = process.env.E2E_STANDIN_URL || "http://127.0.0.1:3901";

export interface CaughtEmail {
  id: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
  link: string | null;
  headers: Record<string, string>;
}

/** The newest email to this address, waiting up to `waitMs` for it to arrive. */
export async function latestEmail(to: string, waitMs = 20_000): Promise<CaughtEmail> {
  const res = await fetch(`${STANDINS}/_test/emails/latest?to=${encodeURIComponent(to)}&wait=${waitMs}`);
  if (!res.ok) throw new Error(`No email reached ${to} within ${waitMs / 1000} s.`);
  return (await res.json()) as CaughtEmail;
}

/**
 * The newest email to this address with this subject, waiting up to `waitMs`. Account emails are sent by the worker's
 * queue, a moment after the page answers, so an older email to the same address may still be the newest at first.
 */
export async function emailWithSubject(to: string, subject: string, waitMs = 20_000): Promise<CaughtEmail> {
  const end = Date.now() + waitMs;
  while (Date.now() < end) {
    const found = (await allEmails(to)).filter((e) => e.subject === subject).pop();
    if (found) return found;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No email "${subject}" reached ${to} within ${waitMs / 1000} s.`);
}

export async function allEmails(to: string): Promise<CaughtEmail[]> {
  return (await (await fetch(`${STANDINS}/_test/emails?to=${encodeURIComponent(to)}`)).json()) as CaughtEmail[];
}

/** The account the next Continue on the stand-in Google page signs in as. */
export async function nextGoogleAccount(email: string, name = "Test Learner") {
  await post("/_test/google", { email, name });
}

/** Moves the site's and the worker's clock forward (ms), or to an offset from real time. */
export async function moveClock(by: { advanceMs?: number; offsetMs?: number }) {
  return post("/_test/clock", by) as Promise<{ offsetMs: number; now: string }>;
}

/** Runs the daily reminders now (as the worker does every 5 minutes), at the test clock's time. */
export async function runRemindersNow(): Promise<Record<string, string>> {
  const res = await fetch(`${SITE}/api/standins/reminders`, { method: "POST" });
  if (!res.ok) throw new Error(`Couldn't run the reminders (${res.status}).`);
  return (await res.json()) as Record<string, string>;
}

/** Sends the "Talk is open again" emails now (as the worker does every 10 minutes), looking at the spending afresh. */
export async function runReopenNow(): Promise<number> {
  const res = await fetch(`${SITE}/api/standins/reopen`, { method: "POST" });
  if (!res.ok) throw new Error(`Couldn't send the reopen emails (${res.status}).`);
  return ((await res.json()) as { sent: number }).sent;
}

/** Makes one learner's AI or speech fail like the real provider: "quota", "error", "down", "slow", or null to clear. */
export async function setFault(userId: string, fault: { llm?: string | null; speech?: string | null }) {
  await post("/_test/faults", { userId, ...fault });
}

/** Messages the owner's alerts posted to the stand-in Slack. */
export async function slackMessages(): Promise<{ text?: string }[]> {
  return (await (await fetch(`${STANDINS}/_test/slack`)).json()) as { text?: string }[];
}

/** Kills the worker hard, waits, and starts it again (the stack script does it). */
export function restartWorker(waitMs = 0) {
  execFileSync(process.execPath, [path.resolve(__dirname, "../../scripts/e2e-stack.mjs"), "restart-worker", String(waitMs)], { stdio: "inherit" });
}

/** Refuse the next few emails, as Resend does in an outage. */
export async function failEmails(times: number, status = 503) {
  await post("/_test/fail", { service: "resend", times, status });
}

/** Uses up a learner's speaking minutes until `leftSec` remain (the site's own test-only route). */
export async function setMinutesLeft(who: { email?: string; userId?: string }, leftSec: number) {
  const res = await fetch(`${SITE}/api/standins/minutes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...who, leftSec }) });
  if (!res.ok) throw new Error(`Could not set minutes: HTTP ${res.status} ${await res.text()}`);
  return res.json() as Promise<{ userId: string; leftSec: number; usedSec: number; plan: string }>;
}

async function post(path: string, body: unknown) {
  const res = await fetch(`${STANDINS}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`Stand-in server refused ${path}: HTTP ${res.status}`);
  return res.json();
}

let sql: postgres.Sql | null = null;

/** Read-only checks against the test stack's database. */
export function db() {
  return (sql ??= postgres(process.env.E2E_DATABASE_URL || "postgres://talk:talk@127.0.0.1:5432/talk_e2e", { max: 2, onnotice: () => {} }));
}

/** A fresh test address. *.test addresses are marked as test accounts and left out of the admin numbers. */
export function testEmail(what: string) {
  return `${what}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}@talk.test`;
}

/** Seconds of speech booked to a learner (what their minutes count). */
export async function usedSeconds(userId: string): Promise<number> {
  const [{ s }] = await db()`select coalesce(sum(seconds), 0)::float as s from speech_usage where user_id = ${userId}`;
  return s;
}

/** A learner's recordings: id, status and error. */
export async function recordingsOf(userId: string) {
  return db()`select id, status, error from sessions where user_id = ${userId} order by created_at`;
}
