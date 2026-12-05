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
 * The email link works the same way from step 2: signed up in the app, the link opens in the phone's browser, whose
 * /check-email page has "Open the Talk app" pointing at /api/app-auth/done.
 *
 * The native half is WebAuthPlugin in mobile/ios/App/App/SceneDelegate.swift and
 * mobile/android/app/src/main/java/app/talk/mobile/WebAuthPlugin.java.
 */
export const APP_AUTH_SCHEME = "talkapp";

/**
 * A redirect to a path on this site, or a full address. Paths stay relative in the Location header: behind a proxy
 * (or `next start` on 0.0.0.0) `request.url` names the server's own address, not the one the browser or app used,
 * and a redirect there would lose the session cookie.
 */
export function redirectTo(to: string) {
  return new NextResponse(null, { status: 307, headers: { Location: to } });
}

/** A redirect that keeps the cookies Better Auth set on `from`. */
export function redirectWithCookies(to: string, from: Response) {
  const out = redirectTo(to);
  for (const cookie of from.headers.getSetCookie()) out.headers.append("set-cookie", cookie);
  return out;
}

export function appReturn(params: Record<string, string>) {
  return NextResponse.redirect(`${APP_AUTH_SCHEME}://auth?${new URLSearchParams(params)}`);
}
