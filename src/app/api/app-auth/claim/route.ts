import { NextResponse } from "next/server";
import { auth, moveEverything } from "@/lib/accounts/auth";
import { redirectWithCookies } from "@/lib/accounts/app-auth";
import { safeNext } from "@/lib/accounts/safe-next";
import { deleteGuestUser } from "@/lib/db";

/** Step 3 (see src/lib/accounts/app-auth.ts): the app's web view swaps the one-time token for the signed-in session. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const token = params.get("token");
  const failed = new URL("/login?error=google", request.url);
  if (!token) return NextResponse.redirect(failed);

  const before = await auth().api.getSession({ headers: request.headers }).catch(() => null);
  const res = await auth().api.verifyOneTimeToken({ body: { token }, headers: request.headers, asResponse: true });
  if (!res.ok) return NextResponse.redirect(failed);
  const signedIn = (await res.json()) as { user: { id: string } };

  // A guest in the app signing in with Google: their data follows them, as it does on the website.
  const guest = before?.user as { id: string; isAnonymous?: boolean | null } | undefined;
  if (guest?.isAnonymous && guest.id !== signedIn.user.id) {
    await moveEverything(guest.id, signedIn.user.id);
    await deleteGuestUser(guest.id);
  }
  return redirectWithCookies(new URL(safeNext(params.get("next")), request.url), res);
}
