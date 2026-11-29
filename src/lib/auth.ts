import "server-only";
import { auth } from "./accounts/auth";
import { openMode } from "./accounts/config";
import { userForKey } from "./accounts/desktop";
import { BUILT_IN_USER_ID } from "./user";

/**
 * Who is calling an API route:
 * - the desktop app, with `Authorization: Bearer <its key>` (one key per connected computer, see accounts/desktop.ts);
 *   a request with a wrong key is refused, never treated as signed out;
 * - otherwise the signed-in browser (Better Auth session cookie), which may be a guest;
 * - with TALK_ALLOW_OPEN=1 (local test servers only), the built-in user.
 * Returns null when nobody is signed in.
 */
export async function requestUserId(request: Request): Promise<string | null> {
  return userIdFromHeaders(request.headers);
}

export async function userIdFromHeaders(headers: Headers): Promise<string | null> {
  const authorization = headers.get("authorization");
  if (authorization) return authorization.startsWith("Bearer ") ? userForKey(authorization.slice(7).trim()) : null;
  const session = await auth().api.getSession({ headers });
  if (session) return session.user.id;
  return openMode() ? BUILT_IN_USER_ID : null;
}

export const unauthorized = () => Response.json({ error: "Sign in, or connect the desktop app again." }, { status: 401 });
