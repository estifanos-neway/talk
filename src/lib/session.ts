import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Sign-in sessions: a signed cookie that names the account and an expiry time, with an HMAC of both. Nothing secret
 * is stored in the browser, and the server keeps no session table.
 *
 * Two modes:
 * - Single-user (no accounts file yet): one password (TALK_PASSWORD) signs the owner in. This is how Talk has
 *   always worked, and it stays the mode until the multi-user migration has run.
 * - Multi-user (the data folder has accounts.db): email and password per account (see accounts.ts).
 * Without a password outside production the app is open (local development), and TALK_ALLOW_OPEN=1 opens it on
 * test servers.
 *
 * This file is also used by the proxy, so it stays free of server-only imports and of the database.
 */
export const SESSION_COOKIE = "talk_session";
export const SESSION_DAYS = 30;
/** The owner's account id: the person whose data was there before accounts existed. */
export const OWNER_ID = "owner";

/** TALK_ALLOW_OPEN=1 explicitly runs without sign-in (local test servers only; never set it on a public server). */
const allowOpen = () => process.env.TALK_ALLOW_OPEN === "1";

/** The accounts file exists: multi-user mode. A cheap check, safe in the proxy. */
export function accountsFileExists(): boolean {
  const dir = path.resolve(/*turbopackIgnore: true*/ process.env.TALK_DATA_DIR || path.join(os.homedir(), ".talk"));
  return fs.existsSync(path.join(/*turbopackIgnore: true*/ dir, "accounts.db"));
}

export function passwordRequired(): boolean {
  if (allowOpen()) return false;
  return Boolean(process.env.TALK_PASSWORD) || process.env.NODE_ENV === "production" || accountsFileExists();
}

/** Production with nothing to sign sessions with: refuse rather than silently run an open app. */
export function misconfigured(): boolean {
  return !allowOpen() && process.env.NODE_ENV === "production" && !process.env.TALK_PASSWORD && !process.env.TALK_SESSION_SECRET;
}

function secret(): string {
  // Changing the password (or the secret) signs everyone out, because the key derives from it.
  return process.env.TALK_SESSION_SECRET || `talk-session:${process.env.TALK_PASSWORD ?? ""}`;
}

function sign(value: string): string {
  return crypto.createHmac("sha256", secret()).update(value).digest("base64url");
}

const ID = /^[a-z0-9-]{1,64}$/i;

export function createSessionToken(userId = OWNER_ID, now = Date.now()): string {
  if (!ID.test(userId)) throw new Error("Bad account id");
  const expires = String(now + SESSION_DAYS * 24 * 60 * 60 * 1000);
  return `${userId}.${expires}.${sign(`${userId}.${expires}`)}`;
}

/**
 * The account a session cookie belongs to, or null when it's missing, expired or forged. Cookies from before
 * accounts existed ("expires.mac") belong to the owner.
 */
export function userFromSessionToken(token: string | undefined, now = Date.now()): string | null {
  if (!token || misconfigured()) return null;
  const parts = token.split(".");
  const [userId, expires, mac] = parts.length === 2 ? [OWNER_ID, parts[0], parts[1]] : parts.length === 3 ? parts : [];
  if (!userId || !expires || !mac || !ID.test(userId) || !/^\d+$/.test(expires) || Number(expires) < now) return null;
  const signed = parts.length === 2 ? expires : `${userId}.${expires}`;
  const expected = Buffer.from(sign(signed));
  const given = Buffer.from(mac);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given) ? userId : null;
}

/**
 * Whether a cookie lets its holder in. In single-user mode only the owner's cookies count, so a member's cookie
 * can't open the owner's data if accounts are ever switched off (rolled back).
 */
export function isValidSessionToken(token: string | undefined, now = Date.now()): boolean {
  const id = userFromSessionToken(token, now);
  return id !== null && (id === OWNER_ID || accountsFileExists());
}

/** Single-user mode's password check. */
export function checkPassword(attempt: string): boolean {
  const password = process.env.TALK_PASSWORD;
  if (!password) return false;
  // Compare hashes so the comparison takes the same time whatever the lengths.
  const a = crypto.createHash("sha256").update(attempt).digest();
  const b = crypto.createHash("sha256").update(password).digest();
  return crypto.timingSafeEqual(a, b);
}

export function readCookie(header: string | null, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) {
      try {
        return decodeURIComponent(v.join("="));
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/** The Set-Cookie value for a new session. */
export function sessionCookie(token: string, secure: boolean): string {
  return [`${SESSION_COOKIE}=${token}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${SESSION_DAYS * 24 * 60 * 60}`, secure ? "Secure" : ""]
    .filter(Boolean)
    .join("; ");
}

/** Whether the browser reached us over HTTPS (behind the reverse proxy, the forwarded header says). */
export const isSecure = (request: Request) => request.headers.get("x-forwarded-proto") === "https" || new URL(request.url).protocol === "https:";
