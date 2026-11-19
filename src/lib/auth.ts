import "server-only";
import crypto from "node:crypto";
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
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

export const unauthorized = () => Response.json({ error: "Sign in, or send a valid desktop app key." }, { status: 401 });
