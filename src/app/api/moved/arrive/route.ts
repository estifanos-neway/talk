import { auth, moveEverything } from "@/lib/accounts/auth";
import { redirectTo, redirectWithCookies } from "@/lib/accounts/app-auth";
import { safeNext } from "@/lib/accounts/safe-next";
import { deleteGuestUser } from "@/lib/db";

type Person = { id: string; isAnonymous?: boolean | null };

/**
 * Arriving from a former address with the one-time token from /api/moved. Whoever is already using Talk here stays who
 * they are: a link must never sign someone out of their account or carry their data away. A guest arriving then brings
 * their recordings along, so nothing is left behind on an address nobody can open any more.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const to = safeNext(params.get("to"));
  const token = params.get("token");
  if (!token) return redirectTo(to);

  const here = (await auth().api.getSession({ headers: request.headers }).catch(() => null))?.user as Person | undefined;
  if (!here) {
    const res = await auth().api.verifyOneTimeToken({ body: { token }, headers: request.headers, asResponse: true });
    console.info(`[moved] arrived: ${res.ok ? "signed in" : "token refused"}`);
    // Used already or too old: the page itself asks them to sign in if it needs to.
    return res.ok ? redirectWithCookies(to, res) : redirectTo(to);
  }

  // Not verifyOneTimeToken: that always signs this browser in as the one arriving.
  const { internalAdapter } = await auth().$context;
  const value = await internalAdapter.consumeVerificationValue(`one-time-token:${token}`);
  const arriving = value ? ((await internalAdapter.findSession(value.value))?.user as Person | undefined) : undefined;
  if (arriving?.isAnonymous && arriving.id !== here.id) {
    await moveEverything(arriving.id, here.id);
    await deleteGuestUser(arriving.id);
    console.info("[moved] arrived: a guest's data joined the person already here");
  }
  return redirectTo(to);
}
