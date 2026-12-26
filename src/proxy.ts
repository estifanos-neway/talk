import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { PATH_HEADER } from "@/lib/path-header";
import { encodeSource, SOURCE_COOKIE, SOURCE_DAYS, sourceFromQuery } from "@/lib/signup-source";

/**
 * Sends visitors without a session cookie to the first screen (/welcome: Explore Talk, Sign in or Create an account),
 * remembering the page they opened so signing in lands there. This is only the quick check: every page and route
 * looks the session up for real (src/lib/current-user.ts). API routes check access themselves (they also accept the
 * desktop app's key) and are left out here so large uploads aren't buffered by the proxy.
 */
export function proxy(request: NextRequest) {
  return rememberSource(request, route(request));
}

/** Pages open to everyone. The proxy sees them only when the link carries a label (the second matcher below). */
const PUBLIC = /^\/(welcome|login|signup|check-email|forgot-password|reset-password|privacy|terms|pricing|guides|reminders\/off)(\/|$)/;

/** Keeps the label of the first labelled link a new visitor opened (?utm_source=..., ?ref=...), for signup_sources. */
function rememberSource(request: NextRequest, response: NextResponse): NextResponse {
  const source = sourceFromQuery(request.nextUrl.searchParams);
  if (!source || request.cookies.has(SOURCE_COOKIE) || getSessionCookie(request)) return response;
  response.cookies.set(SOURCE_COOKIE, encodeSource(source), {
    httpOnly: true,
    sameSite: "lax",
    secure: request.headers.get("x-forwarded-proto") === "https" || request.nextUrl.protocol === "https:",
    path: "/",
    maxAge: SOURCE_DAYS * 24 * 60 * 60,
  });
  return response;
}

function route(request: NextRequest): NextResponse {
  const path = request.nextUrl.pathname;
  if (process.env.TALK_ALLOW_OPEN === "1") return NextResponse.next();
  if (PUBLIC.test(path)) return NextResponse.next();
  if (getSessionCookie(request)) {
    // A cookie whose session has ended still gets here: the page then sends them to sign in (currentUserId), and this
    // tells it which page to come back to.
    const headers = new Headers(request.headers);
    headers.set(PATH_HEADER, path + request.nextUrl.search);
    return NextResponse.next({ request: { headers } });
  }
  // Without a cookie we can't tell a new visitor from someone signed out, so both get the first screen: "Explore Talk"
  // starts as a guest, and "Sign in" signs in and comes back to the page they asked for.
  // The desktop app's "Sign in with Talk" is only for people with an account: straight to the sign-in page.
  // On the test stack only: which pages arrive without a session (the phone journeys check sign-ins with it).
  if (process.env.TALK_STANDINS === "1") console.info(`[proxy] no session cookie: ${path}`);
  const url = new URL(path === "/desktop/connect" ? "/login" : "/welcome", request.url);
  const next = path + request.nextUrl.search;
  if (path !== "/" && path !== "/start") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  // Public: the first screen, the sign-in, sign-up and password pages, the privacy policy and terms (Google and visitors read them
  // before signing in), the pricing page and the speaking guides, Next's own assets, robots.txt and the sitemap (for search engines), the link preview's picture (fetched by the apps a link is shared in), the icons and web manifest (fetched before sign-in by browsers adding Talk
  // to a home screen), the artwork (fetched by the image optimiser), the service worker (fetched by the browser to
  // check for updates) and the page behind a reminder email's unsubscribe link (it works without signing in).
  matcher: [
    "/((?!api/|welcome|login|signup|check-email|forgot-password|reset-password|privacy|terms|pricing|guides|reminders/off|sw.js|_next/|robots.txt|sitemap.xml|opengraph-image.jpg|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|icons/|art/).*)",
    // The public pages too, but only for a labelled link, to remember the label (rememberSource).
    { source: "/((?!api/|_next/|icons/|art/).*)", has: [{ type: "query", key: "utm_source" }] },
    { source: "/((?!api/|_next/|icons/|art/).*)", has: [{ type: "query", key: "ref" }] },
  ],
};
