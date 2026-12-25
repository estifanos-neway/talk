import { requestUserId, unauthorized } from "@/lib/auth";
import { emailOf, putReopenNote } from "@/lib/db";
import { freeChecksPaused } from "@/lib/limits";
import { guardRate } from "@/lib/limits/rate";

/**
 * "Email me when it's open", while free recordings are paused. JSON { email }; someone with an account needs none
 * (theirs is used). One address per person; it is deleted when the one email goes out (src/lib/limits/reopen.ts).
 */
export async function POST(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const limited = await guardRate(request, "reopen", userId);
  if (limited) return limited;
  if (!(await freeChecksPaused(userId))) return Response.json({ open: true });
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = (await emailOf(userId)) ?? (typeof body?.email === "string" ? body.email.trim().toLowerCase() : "");
  if (email.length > 254 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;".]{2,}$/.test(email)) return Response.json({ error: "That doesn't look like an email address." }, { status: 400 });
  await putReopenNote(userId, email);
  return Response.json({ ok: true, email });
}
