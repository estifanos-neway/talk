import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Sends visitors without a session cookie to the sign-in page. This is only the quick check: every page and route
 * looks the session up for real (src/lib/current-user.ts). API routes check access themselves (they also accept the
 * desktop app's key) and are left out here so large uploads aren't buffered by the proxy.
 */
export function proxy(request: NextRequest) {
  if (process.env.TALK_ALLOW_OPEN === "1" || getSessionCookie(request)) return NextResponse.next();
  const url = new URL("/login", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  // Public: the sign-in, sign-up and password pages, the privacy policy and terms (Google and visitors read them
  // before signing in), Next's own assets, the icons and web manifest (fetched before sign-in by browsers adding Talk
  // to a home screen), the artwork (fetched by the image optimiser), the service worker (fetched by the browser to
  // check for updates) and the page behind a reminder email's unsubscribe link (it works without signing in).
  matcher: [
    "/((?!api/|login|signup|check-email|forgot-password|reset-password|privacy|terms|reminders/off|sw.js|_next/|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|icons/|art/).*)",
  ],
};
