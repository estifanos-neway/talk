import "server-only";
import crypto from "node:crypto";
import { insertDesktopKey, saveOneTimeCode, takeOneTimeCode, userForDesktopKey } from "../db";

/**
 * The desktop app's access: each connected computer has its own key, which belongs to one account. The app gets it
 * by "Sign in with Talk":
 * 1. The app opens /desktop/connect?port=…&state=… in the browser. The signed-in person taps Connect.
 * 2. The page sends the browser to the app's own address on this computer (127.0.0.1:port) with a one-time code.
 * 3. The app swaps the code for its key (POST /api/desktop/exchange). Codes last 2 minutes and work once.
 * The key never appears in a URL or the browser history, and only its hash is stored.
 */
const CODE_TTL_MS = 2 * 60 * 1000;
const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

/** Keys start with "talk_" so they're recognisable if one ever ends up somewhere it shouldn't. */
export async function createDesktopKey(userId: string, label: string): Promise<{ id: string; token: string }> {
  const token = `talk_${crypto.randomBytes(24).toString("base64url")}`;
  const id = crypto.randomUUID();
  await insertDesktopKey(userId, { id, label: label.slice(0, 60) || "Desktop app", tokenHash: sha256(token) });
  return { id, token };
}

export async function userForKey(token: string): Promise<string | null> {
  return (await ownerOfKey(token))?.userId ?? null;
}

/** The account a key belongs to and which of its computers it is, or null for a key that doesn't work. */
export async function ownerOfKey(token: string): Promise<{ userId: string; keyId: string } | null> {
  if (!token.startsWith("talk_") || token.length > 100) return null;
  return userForDesktopKey(sha256(token));
}

export async function issueDesktopCode(userId: string): Promise<string> {
  const code = crypto.randomBytes(24).toString("base64url");
  await saveOneTimeCode(`desktop:${sha256(code)}`, userId, new Date(Date.now() + CODE_TTL_MS));
  return code;
}

/** A new key for the account the code was made for, or null when the code is unknown, used or expired. */
export async function exchangeDesktopCode(code: string, label: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(code)) return null;
  const userId = await takeOneTimeCode(`desktop:${sha256(code)}`);
  return userId ? (await createDesktopKey(userId, label)).token : null;
}

/** Only the app on this same computer may receive the code. */
export const validPort = (port: unknown): port is string => typeof port === "string" && /^\d{4,5}$/.test(port) && Number(port) >= 1024 && Number(port) <= 65535;
export const validState = (state: unknown): state is string => typeof state === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(state);
