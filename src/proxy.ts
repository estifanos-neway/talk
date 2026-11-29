import { NextResponse, type NextRequest } from "next/server";
import { isValidSessionToken, passwordRequired, SESSION_COOKIE } from "./lib/session";

/**
 * Sends signed-out visitors to the login page. API routes check access themselves (they also accept the desktop
 * app's key), and are left out here so large uploads aren't buffered by the proxy.
 */
export function proxy(request: NextRequest) {
  if (!passwordRequired() || isValidSessionToken(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  const url = new URL("/login", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  // Public: the login page, the privacy policy and terms (Google and visitors read them before signing in), Next's own assets, the icons and web manifest (fetched before sign-in by browsers adding
  // Talk to a home screen) and the artwork (fetched by the image optimiser).
  matcher: ["/((?!api/|login|privacy|terms|_next/|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|icons/|art/).*)"],
};
