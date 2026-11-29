import { auth } from "@/lib/accounts/auth";

/** The menu's Sign out: ends this browser's session and goes to the sign-in page. */
export async function POST(request: Request) {
  const res = await auth().api.signOut({ headers: request.headers, asResponse: true }).catch(() => null);
  const headers = new Headers({ Location: "/login" });
  for (const cookie of res?.headers.getSetCookie() ?? []) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}
