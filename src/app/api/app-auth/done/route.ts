import { auth } from "@/lib/accounts/auth";
import { appReturn } from "@/lib/accounts/app-auth";
import { safeNext } from "@/lib/accounts/safe-next";

/** Step 2 (see src/lib/accounts/app-auth.ts): back from Google in the sign-in sheet; hand a one-time token to the app. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const error = params.get("error");
  if (error) return appReturn({ error });
  const result = await auth()
    .api.generateOneTimeToken({ headers: request.headers })
    .catch(() => null);
  if (!result?.token) return appReturn({ error: "session" });
  return appReturn({ token: result.token, next: safeNext(params.get("next")) });
}
