import { auth } from "@/lib/accounts/auth";
import { requestUserId, unauthorized } from "@/lib/auth";
import { CannotDelete, CONFIRM_WORD, deleteAccount } from "@/lib/account-data";

/**
 * POST {confirm: "delete"}: deletes the signed-in person's account, all their rows and all their audio, then signs
 * this browser out. Only from the browser: a desktop key can't delete the account it belongs to.
 */
export async function POST(request: Request) {
  if (request.headers.get("authorization")) return Response.json({ error: "Delete your account from the Talk website." }, { status: 403 });
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const body = (await request.json().catch(() => null)) as { confirm?: unknown } | null;
  if (typeof body?.confirm !== "string" || body.confirm.trim().toLowerCase() !== CONFIRM_WORD)
    return Response.json({ error: `Type "${CONFIRM_WORD}" to confirm.` }, { status: 400 });

  // Sign out first, to collect the cookie-clearing headers while the session still exists.
  const signOut = await auth().api.signOut({ headers: request.headers, asResponse: true }).catch(() => null);
  try {
    await deleteAccount(userId);
  } catch (err) {
    if (err instanceof CannotDelete) return Response.json({ error: err.message }, { status: 400 });
    throw err;
  }
  const headers = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
  for (const cookie of signOut?.headers.getSetCookie() ?? []) headers.append("Set-Cookie", cookie);
  return new Response(JSON.stringify({ deleted: true }), { headers });
}
