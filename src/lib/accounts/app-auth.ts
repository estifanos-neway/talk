import "server-only";
import { NextResponse } from "next/server";

/**
 * Google sign-in from the phone app. Google refuses sign-ins inside an app's web view, so the app runs the Google step
 * in Apple's sign-in sheet, which has its own cookies:
 *
 * 1. The app opens /api/app-auth/google in the sheet: Google sign-in starts there as on the website.
 * 2. Google comes back to /api/app-auth/done (still in the sheet), which swaps the new session for a one-time token
 *    (2 minutes, one use) and redirects to `talkapp://auth?token=...`. That closes the sheet and hands the address back.
 * 3. The app's web view opens /api/app-auth/claim?token=..., which signs the web view in with that session. A guest
 *    who was using the app has their data moved into the account, as on the website.
 *
 * The native half is WebAuthPlugin in mobile/ios/App/App/SceneDelegate.swift.
 */
export const APP_AUTH_SCHEME = "talkapp";

/** A redirect that keeps the cookies Better Auth set on `from`. */
export function redirectWithCookies(to: string | URL, from: Response) {
  const out = NextResponse.redirect(to);
  for (const cookie of from.headers.getSetCookie()) out.headers.append("set-cookie", cookie);
  return out;
}

export function appReturn(params: Record<string, string>) {
  return NextResponse.redirect(`${APP_AUTH_SCHEME}://auth?${new URLSearchParams(params)}`);
}
