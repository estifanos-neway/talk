import { auth, moveEverything } from "@/lib/accounts/auth";
import { redirectTo, redirectWithCookies } from "@/lib/accounts/app-auth";
import { safeNext } from "@/lib/accounts/safe-next";
import { deleteGuestUser } from "@/lib/db";

/** Step 3 (see src/lib/accounts/app-auth.ts): the app's web view swaps the one-time token for the signed-in session. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const token = params.get("token");
  const failed = "/login?error=google";
  if (!token) {
    console.info("[app-auth] claim: no token");
    return redirectTo(failed);
  }

  const before = await auth().api.getSession({ headers: request.headers }).catch(() => null);
  const res = await auth().api.verifyOneTimeToken({ body: { token }, headers: request.headers, asResponse: true });
  if (!res.ok) {
    // Already signed in to an account here (the same link opened twice, e.g. a double tap on "Open the Talk app"):
    // carry on rather than show an error.
    const current = before?.user as { isAnonymous?: boolean | null } | undefined;
    const already = Boolean(current && !current.isAnonymous);
    console.info(`[app-auth] claim: token refused (${res.status})${already ? ", already signed in" : ""}`);
    return redirectTo(already ? safeNext(params.get("next")) : failed);
  }
  const signedIn = (await res.json()) as { user: { id: string } };

  // A guest in the app signing in with Google: their data follows them, as it does on the website.
  const guest = before?.user as { id: string; isAnonymous?: boolean | null } | undefined;
  if (guest?.isAnonymous && guest.id !== signedIn.user.id) {
    await moveEverything(guest.id, signedIn.user.id);
    await deleteGuestUser(guest.id);
  }
  // Outcomes only (no token, no ids): tells "the app never claimed" from "claimed but kept no session" in the logs.
  const cookies = res.headers.getSetCookie().length;
  console.info(`[app-auth] claim: signed in${guest?.isAnonymous ? " (guest moved)" : ""}, ${cookies} cookie(s)`);
  return redirectWithCookies(safeNext(params.get("next")), res);
}
