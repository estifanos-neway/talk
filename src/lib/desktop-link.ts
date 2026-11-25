import "server-only";
import crypto from "node:crypto";
import { createApiToken, multiUser } from "./accounts";
import { OWNER_ID } from "./session";

/**
 * Connecting the desktop app by signing in, instead of copying a key:
 * 1. The app opens /desktop/connect?port=…&state=… in the browser. The signed-in user confirms.
 * 2. The page sends the browser to the app's own address on this computer (127.0.0.1:port) with a one-time code.
 * 3. The app swaps the code for its own key (POST /api/desktop/exchange). Codes last 2 minutes and work once.
 * The key itself never appears in a URL or the browser history.
 */
interface Pending {
  userId: string;
  expires: number;
}

// One server process: kept on globalThis so every route and action sees the same codes.
const codes: Map<string, Pending> = ((globalThis as { __talkDesktopCodes?: Map<string, Pending> }).__talkDesktopCodes ??= new Map());
const TTL_MS = 2 * 60 * 1000;
const hash = (code: string) => crypto.createHash("sha256").update(code).digest("hex");

export function issueDesktopCode(userId: string): string {
  const now = Date.now();
  for (const [k, v] of codes) if (v.expires < now) codes.delete(k);
  const code = crypto.randomBytes(24).toString("base64url");
  codes.set(hash(code), { userId, expires: now + TTL_MS });
  return code;
}

/** The desktop key for a one-time code, or null when it's unknown, used or expired. */
export function exchangeDesktopCode(code: string, label: string): string | null {
  const key = hash(code);
  const pending = codes.get(key);
  codes.delete(key);
  if (!pending || pending.expires < Date.now()) return null;
  return keyFor(pending.userId, label);
}

/** A key for this account's desktop app: a new per-account key, or (single-user) the server's key. */
export function keyFor(userId: string, label: string): string | null {
  if (multiUser()) return createApiToken(userId, label).token;
  return userId === OWNER_ID ? (process.env.TALK_API_TOKEN ?? null) : null;
}

/** Only the app on this same computer may receive the code. */
export const validPort = (port: unknown) => typeof port === "string" && /^\d{4,5}$/.test(port) && Number(port) >= 1024 && Number(port) <= 65535;
export const validState = (state: unknown) => typeof state === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(state);
