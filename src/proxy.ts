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
  // Public: the login and sign-up pages, Next's own assets, the favicon and the artwork (fetched by the image optimiser).
  matcher: ["/((?!api/|login|signup|_next/|favicon.ico|art/).*)"],
};
