import { auth } from "@/lib/accounts/auth";
import { ownerOfKey } from "@/lib/accounts/desktop";
import { unauthorized } from "@/lib/auth";
import { guardRate } from "@/lib/limits/rate";

/**
 * The desktop app signs its own window in with its key (Authorization: Bearer): answers with the session cookie of the
 * key's account (src/lib/accounts/desktop-session.ts). 401 = the key no longer works, so the app asks to sign in again.
 */
export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const owner = authorization.startsWith("Bearer ") ? await ownerOfKey(authorization.slice(7).trim()) : null;
  if (!owner) return (await guardRate(request, "desktopBadKey", null)) ?? unauthorized();
  const limited = await guardRate(request, "desktopSession", owner.userId);
  if (limited) return limited;
  const started = await auth().api.startDesktopSession({ body: owner, headers: request.headers, asResponse: true });
  if (!started.ok) return unauthorized();
  const headers = new Headers({ "Cache-Control": "no-store" });
  for (const cookie of started.headers.getSetCookie()) headers.append("Set-Cookie", cookie);
  return Response.json({ ok: true }, { headers });
}
