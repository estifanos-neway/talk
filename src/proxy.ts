import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Sends visitors without a session cookie to the first screen (/welcome: "I'm new here" or "I have an account") when
 * they open Talk itself, and to the sign-in page when they followed a link deeper in. This is only the quick check: every page and route
 * looks the session up for real (src/lib/current-user.ts). API routes check access themselves (they also accept the
 * desktop app's key) and are left out here so large uploads aren't buffered by the proxy.
 */
export function proxy(request: NextRequest) {
  if (process.env.TALK_ALLOW_OPEN === "1" || getSessionCookie(request)) return NextResponse.next();
  const path = request.nextUrl.pathname;
  if (path === "/" || path === "/start") return NextResponse.redirect(new URL("/welcome", request.url));
  const url = new URL("/login", request.url);
  const next = path + request.nextUrl.search;
  if (next !== "/") url.searchParams.set("next", next);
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
