import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Sends visitors without a session cookie to the first screen (/welcome: "I'm new here" or "I have an account"),
 * remembering the page they opened so signing in lands there. This is only the quick check: every page and route
 * looks the session up for real (src/lib/current-user.ts). API routes check access themselves (they also accept the
 * desktop app's key) and are left out here so large uploads aren't buffered by the proxy.
 */
export function proxy(request: NextRequest) {
  if (process.env.TALK_ALLOW_OPEN === "1" || getSessionCookie(request)) return NextResponse.next();
  const path = request.nextUrl.pathname;
  // Without a cookie we can't tell a new visitor from someone signed out, so both get the first screen: "I'm new here"
  // starts as a guest, and "I have an account" signs in and comes back to the page they asked for.
  const url = new URL("/welcome", request.url);
  const next = path + request.nextUrl.search;
  if (path !== "/" && path !== "/start") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  // Public: the first screen, the sign-in, sign-up and password pages, the privacy policy and terms (Google and visitors read them
  // before signing in), the pricing page, Next's own assets, the icons and web manifest (fetched before sign-in by browsers adding Talk
  // to a home screen), the artwork (fetched by the image optimiser), the service worker (fetched by the browser to
  // check for updates) and the page behind a reminder email's unsubscribe link (it works without signing in).
  matcher: [
    "/((?!api/|welcome|login|signup|check-email|forgot-password|reset-password|privacy|terms|pricing|reminders/off|sw.js|_next/|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|icons/|art/).*)",
  ],
};
