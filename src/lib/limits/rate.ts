import "server-only";
import { hitRateLimit, pruneRateLimits } from "../db";
import { clientIp } from "./meter";

/**
 * Rate limits for Talk's own API routes, counted in PostgreSQL so they hold across restarts and processes (sign-up
 * and sign-in limits are Better Auth's, in src/lib/accounts/auth.ts). Fixed windows: at most `max` requests per
 * `windowSec` per person (or per address when nobody is signed in). If the database can't count, the request goes
 * through: the spending caps still stand behind it.
 */
export const RULES = {
  recording: { max: 20, windowSec: 3600 },
  upload: { max: 10, windowSec: 3600 },
  speaker: { max: 20, windowSec: 3600 },
  drill: { max: 120, windowSec: 3600 },
  attempt: { max: 150, windowSec: 3600 },
  steps: { max: 300, windowSec: 3600 },
  speech: { max: 300, windowSec: 3600 },
  lessons: { max: 60, windowSec: 3600 },
  exchange: { max: 10, windowSec: 600 },
  /** The desktop app signing its own window in (/api/desktop/session): once per start or ended session. */
  desktopSession: { max: 60, windowSec: 3600 },
  /** The same with a key that doesn't work, per address. Apart from `exchange`, so it can't block signing in again. */
  desktopBadKey: { max: 30, windowSec: 600 },
  billing: { max: 30, windowSec: 3600 },
  /** New guests (people starting without an account) per network per day. Their minutes are capped per network too. */
  guest: { max: Number(process.env.TALK_GUESTS_PER_NETWORK_DAILY) || 8, windowSec: 86400 },
  /** New guests per phone (the phone apps' device ID) per day. Their minutes are shared per phone too. */
  guestDevice: { max: Number(process.env.TALK_GUESTS_PER_DEVICE_DAILY) || 3, windowSec: 86400 },
  /** "Email me when it's open" (/api/reopen). */
  reopen: { max: 5, windowSec: 3600 },
  api: { max: 600, windowSec: 600 },
  /** Error reports from the browser's error screens (/api/errors), per address. */
  errors: { max: 30, windowSec: 600 },
} as const;

export type RateBucket = keyof typeof RULES;

export async function rateLimit(bucket: RateBucket, who: string, now = Date.now()): Promise<{ ok: true } | { ok: false; retryAfterSec: number }> {
  const { max, windowSec } = RULES[bucket];
  const start = Math.floor(now / 1000 / windowSec) * windowSec;
  try {
    const count = await hitRateLimit(`${bucket}:${who}`, new Date(start * 1000));
    if (Math.random() < 0.01) pruneRateLimits(new Date(now - 24 * 3600 * 1000)).catch(() => {});
    if (count > max) return { ok: false, retryAfterSec: Math.max(1, start + windowSec - Math.floor(now / 1000)) };
  } catch (err) {
    console.warn("[limits] rate limit not counted:", (err as Error).message);
  }
  return { ok: true };
}

/**
 * For a route: null when the request may go on, otherwise the 429 answer to return. Counts per user when known,
 * else per address.
 */
export async function guardRate(request: Request, bucket: RateBucket, userId: string | null): Promise<Response | null> {
  const who = userId ? `u:${userId}` : `ip:${clientIp(request.headers) ?? "unknown"}`;
  const r = await rateLimit(bucket, who);
  if (r.ok) return null;
  const wait = r.retryAfterSec >= 120 ? `${Math.ceil(r.retryAfterSec / 60)} minutes` : `${r.retryAfterSec} seconds`;
  return Response.json(
    { error: `That's a lot of requests in a short time. Please wait ${wait} and try again.`, limit: { code: "rate", action: null } },
    { status: 429, headers: { "Retry-After": String(r.retryAfterSec) } },
  );
}
