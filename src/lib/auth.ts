import "server-only";
import crypto from "node:crypto";
import { findUser, multiUser, OWNER, userForApiToken, type Account } from "./accounts";
import { setAppState } from "./db";
import { OWNER_ID, passwordRequired, readCookie, SESSION_COOKIE, userFromSessionToken } from "./session";
import { enterAsUser, runAsUser } from "./user-context";

/**
 * Who may call the API, and as whom:
 * - the signed-in user (session cookie from the login page), or
 * - the desktop app, with `Authorization: Bearer <key>`: a per-account key from the Connect page, or (for the owner,
 *   kept working through the move to accounts) the server's TALK_API_TOKEN.
 * Without a password outside production (local development), everything is allowed, as the owner.
 *
 * On success the rest of the request runs as that account (its database and files only).
 */
export function authorize(request: Request): Account | null {
  const account = resolve(request);
  if (account) enterAsUser(account);
  return account;
}

/** Kept for the existing routes: true when the request may go on (and it now runs as its account). */
export const isAuthorized = (request: Request) => authorize(request) !== null;

function resolve(request: Request): Account | null {
  if (!passwordRequired()) return OWNER;
  const id = userFromSessionToken(readCookie(request.headers.get("cookie"), SESSION_COOKIE));
  if (id) {
    if (!multiUser()) return id === OWNER_ID ? OWNER : null;
    const account = findUser(id);
    if (account) return account;
  }
  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!given) return null;
  const account = multiUser() ? userForApiToken(given) : null;
  if (account) return seen(account);
  const legacy = process.env.TALK_API_TOKEN;
  if (legacy && safeEqual(given, legacy)) return seen(multiUser() ? findUser(OWNER_ID) : OWNER);
  return null;
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const lastNoted = new Map<string, number>();
/** Remembers when this account's desktop app (the only bearer-key client) last reached the server, for Connect. */
function seen(account: Account | null): Account | null {
  if (!account) return null;
  if (Date.now() - (lastNoted.get(account.id) ?? 0) < 60_000) return account;
  lastNoted.set(account.id, Date.now());
  try {
    runAsUser(account, () => setAppState("desktop_last_seen", new Date().toISOString()));
  } catch {
    // Never let bookkeeping block a request.
  }
  return account;
}

export const unauthorized = () => Response.json({ error: "Sign in, or send a valid desktop app key." }, { status: 401 });
