import "server-only";
import crypto from "node:crypto";
import { setAppState } from "./db";
import { BUILT_IN_USER_ID } from "./user";
import { isValidSessionToken, passwordRequired, readCookie, SESSION_COOKIE } from "./session";

/**
 * Who may call the API:
 * - the signed-in user (session cookie from the login page), or
 * - the desktop app, with `Authorization: Bearer <TALK_API_TOKEN>`.
 * Without TALK_PASSWORD outside production (local development), everything is allowed.
 */
export function isAuthorized(request: Request): boolean {
  if (!passwordRequired()) return true;
  if (isValidSessionToken(readCookie(request.headers.get("cookie"), SESSION_COOKIE))) return true;
  const token = process.env.TALK_API_TOKEN;
  if (!token) return false;
  const header = request.headers.get("authorization") ?? "";
  const given = Buffer.from(header.startsWith("Bearer ") ? header.slice(7) : "");
  const expected = Buffer.from(token);
  const ok = given.length === expected.length && crypto.timingSafeEqual(given, expected);
  if (ok) noteDesktopSeen();
  return ok;
}

let lastNoted = 0;
/** Remembers when the desktop app (the only bearer-key client) last reached the server, for the Connect page. */
function noteDesktopSeen() {
  if (Date.now() - lastNoted < 60_000) return;
  lastNoted = Date.now();
  // The shared desktop key belongs to the built-in user until accounts give each person their own key.
  setAppState(BUILT_IN_USER_ID, "desktop_last_seen", new Date().toISOString()).catch(() => {
    // Never let bookkeeping block a request.
  });
}

export const unauthorized = () => Response.json({ error: "Sign in, or send a valid desktop app key." }, { status: 401 });
