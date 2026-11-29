import crypto from "node:crypto";

/**
 * Single-user login: one password (TALK_PASSWORD), and a signed session cookie.
 * The cookie holds an expiry time and an HMAC of it; nothing secret is stored in the browser.
 * Without TALK_PASSWORD the app is open, which is only allowed outside production (local development).
 */
export const SESSION_COOKIE = "talk_session";
export const SESSION_DAYS = 30;

/** TALK_ALLOW_OPEN=1 explicitly runs without sign-in (local test servers only; never set it on a public server). */
const allowOpen = () => process.env.TALK_ALLOW_OPEN === "1";

export function passwordRequired(): boolean {
  if (allowOpen()) return false;
  return Boolean(process.env.TALK_PASSWORD) || process.env.NODE_ENV === "production";
}

/** Production without a password: refuse rather than silently run an open app. */
export function misconfigured(): boolean {
  return !allowOpen() && process.env.NODE_ENV === "production" && !process.env.TALK_PASSWORD;
}

function secret(): string {
  // Changing the password signs everyone out, because the key derives from it.
  return process.env.TALK_SESSION_SECRET || `talk-session:${process.env.TALK_PASSWORD ?? ""}`;
}

function sign(value: string): string {
  return crypto.createHmac("sha256", secret()).update(value).digest("base64url");
}

export function createSessionToken(now = Date.now()): string {
  const expires = String(now + SESSION_DAYS * 24 * 60 * 60 * 1000);
  return `${expires}.${sign(expires)}`;
}

export function isValidSessionToken(token: string | undefined, now = Date.now()): boolean {
  if (!token || misconfigured()) return false;
  const [expires, mac] = token.split(".");
  if (!expires || !mac || Number(expires) < now) return false;
  const expected = Buffer.from(sign(expires));
  const given = Buffer.from(mac);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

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
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}
