import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, isSignedIn } from "./lib/auth";

/**
 * Every page needs the admin sign-in, except the login page itself and Next's own files.
 * Pages check again on the server (see adminContext), so a gap here alone doesn't open anything.
 */
export function proxy(request: NextRequest) {
  if (isSignedIn(request.cookies.get(ADMIN_COOKIE)?.value)) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/api/")) return new NextResponse("Not signed in", { status: 401 });
  const url = new URL("/login", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!login|api/login|api/logout|_next/|favicon.ico|sky-and-fields.jpg).*)"],
};
