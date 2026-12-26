import { connection, NextResponse } from "next/server";
import { auth } from "@/lib/accounts/auth";
import { googleEnabled } from "@/lib/accounts/config";
import { redirectTo, redirectWithCookies } from "@/lib/accounts/app-auth";
import { onFormerAddress, siteOrigin } from "@/lib/site-address";
import { safeNext } from "@/lib/accounts/safe-next";

/** Step 1 of Google sign-in from the phone app (see src/lib/accounts/app-auth.ts): opened in Apple's sign-in sheet. */
export async function GET(request: Request) {
  // Answer live: without this the build prerendered the "Google sign-in is off" answer (no keys at build time) and the
  // live site served it for a year (s-maxage), so Google sign-in in the phone apps was a 404.
  await connection();
  if (!googleEnabled()) return NextResponse.json({ error: "Google sign-in is off" }, { status: 404 });
  const next = safeNext(new URL(request.url).searchParams.get("next"));
  // Google comes back to the current address, so the sign-in has to start there too (its cookies belong to one address).
  // The token at the end works for an app that is still on a former address.
  if (onFormerAddress(request.headers)) return redirectTo(`${siteOrigin()}/api/app-auth/google?next=${encodeURIComponent(next)}`);
  const done = `/api/app-auth/done?next=${encodeURIComponent(next)}`;
  const res = await auth().api.signInSocial({
    body: { provider: "google", callbackURL: done, newUserCallbackURL: done, errorCallbackURL: "/api/app-auth/done?error=google" },
    headers: request.headers,
    asResponse: true,
  });
  const body = (await res.json().catch(() => null)) as { url?: string } | null;
  if (!res.ok || !body?.url) return redirectTo("/api/app-auth/done?error=google");
  return redirectWithCookies(body.url, res);
}
