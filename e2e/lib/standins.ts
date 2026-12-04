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
