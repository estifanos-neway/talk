import { auth } from "@/lib/accounts/auth";
import { redirectTo } from "@/lib/accounts/app-auth";
import { safeNext } from "@/lib/accounts/safe-next";
import { onFormerAddress, siteOrigin } from "@/lib/site-address";

/**
 * Leaving a former address (src/lib/site-address.ts). Cookies belong to one address, so someone signed in here, or
 * using Talk without an account, would arrive at the new one as a stranger. This swaps their session for a one-time
 * token (2 minutes, one use) that /api/moved/arrive on the new address turns back into the same session.
 */
export async function GET(request: Request) {
  const to = safeNext(new URL(request.url).searchParams.get("to"));
  const site = siteOrigin();
  if (!site || !onFormerAddress(request.headers)) return redirectTo(to);
  const session = await auth()
    .api.generateOneTimeToken({ headers: request.headers })
    .catch(() => null);
  const res = redirectTo(session?.token ? `${site}/api/moved/arrive?${new URLSearchParams({ token: session.token, to })}` : site + to);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
