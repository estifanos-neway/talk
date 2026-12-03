import { NextResponse } from "next/server";
import { auth } from "@/lib/accounts/auth";
import { googleEnabled } from "@/lib/accounts/config";
import { redirectWithCookies } from "@/lib/accounts/app-auth";
import { safeNext } from "@/lib/accounts/safe-next";

/** Step 1 of Google sign-in from the phone app (see src/lib/accounts/app-auth.ts): opened in Apple's sign-in sheet. */
export async function GET(request: Request) {
  if (!googleEnabled()) return NextResponse.json({ error: "Google sign-in is off" }, { status: 404 });
  const next = safeNext(new URL(request.url).searchParams.get("next"));
  const done = `/api/app-auth/done?next=${encodeURIComponent(next)}`;
  const res = await auth().api.signInSocial({
    body: { provider: "google", callbackURL: done, newUserCallbackURL: done, errorCallbackURL: "/api/app-auth/done?error=google" },
    headers: request.headers,
    asResponse: true,
  });
  const body = (await res.json().catch(() => null)) as { url?: string } | null;
  if (!res.ok || !body?.url) return NextResponse.redirect(new URL("/api/app-auth/done?error=google", request.url));
  return redirectWithCookies(body.url, res);
}
