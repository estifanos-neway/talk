import crypto from "node:crypto";

/**
 * The dashboard's own sign-in, separate from the main site's: its own password (TALK_ADMIN_PASSWORD), its own signed
 * cookie, and nothing shared with the site. Signing in to Talk never signs you in here, and the other way round.
 *
 * The cookie holds an expiry time and an HMAC of it; nothing secret is stored in the browser.
 * Without TALK_ADMIN_PASSWORD every page is locked, unless ADMIN_ALLOW_OPEN=1 (local test servers only).
 */
export const ADMIN_COOKIE = "talk_admin";
export const SESSION_HOURS = 12;

/** ADMIN_ALLOW_OPEN=1 runs without sign-in. For local test servers bound to 127.0.0.1; never on a public server. */
export const allowOpen = () => process.env.ADMIN_ALLOW_OPEN === "1";

/** No password set: nobody can sign in, and the login page says what to set. */
export const notSetUp = () => !allowOpen() && !process.env.TALK_ADMIN_PASSWORD;

function secret(): string {
  // Changing the password signs everyone out, because the key derives from it.
  return process.env.TALK_ADMIN_SECRET || `talk-admin:${process.env.TALK_ADMIN_PASSWORD ?? ""}`;
}

const sign = (value: string) => crypto.createHmac("sha256", secret()).update(value).digest("base64url");

export function createAdminToken(now = Date.now()): string {
  const expires = String(now + SESSION_HOURS * 3_600_000);
  return `${expires}.${sign(expires)}`;
}

/** True when the request may see the dashboard. */
export function isSignedIn(token: string | undefined, now = Date.now()): boolean {
  if (allowOpen()) return true;
  if (!token || notSetUp()) return false;
  const [expires, mac] = token.split(".");
  if (!expires || !mac || !(Number(expires) > now)) return false;
  const expected = Buffer.from(sign(expires));
  const given = Buffer.from(mac);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

export function checkPassword(attempt: string): boolean {
  const password = process.env.TALK_ADMIN_PASSWORD;
  if (!password) return false;
  // Compare hashes so the comparison takes the same time whatever the lengths.
  const a = crypto.createHash("sha256").update(attempt).digest();
  const b = crypto.createHash("sha256").update(password).digest();
  return crypto.timingSafeEqual(a, b);
}

/** At most 5 wrong passwords per address per 15 minutes. In memory: a restart clears it, which is fine for one admin. */
const failures = new Map<string, { count: number; since: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

export function isLockedOut(ip: string, now = Date.now()): boolean {
  const r = failures.get(ip);
  return !!r && now - r.since < WINDOW_MS && r.count >= MAX_FAILURES;
}

export function noteFailure(ip: string, now = Date.now()) {
  const r = failures.get(ip);
  const fresh = !r || now - r.since >= WINDOW_MS;
  failures.set(ip, { count: fresh ? 1 : r.count + 1, since: fresh ? now : r.since });
}

export const clearFailures = (ip: string) => failures.delete(ip);

/** Only paths on this site, so the login form can't be used to send someone elsewhere. */
export const safeNext = (next: unknown) => (typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/");
