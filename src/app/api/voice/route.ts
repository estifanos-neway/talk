import { isAuthorized, unauthorized } from "@/lib/auth";
import { deleteVoiceProfile, getVoiceProfile } from "@/lib/db";

/** Whether Talk has learned the user's voice yet. */
export async function GET(request: Request) {
  if (!isAuthorized(request)) return unauthorized();
  const p = getVoiceProfile();
  return Response.json({ learned: Boolean(p), recordings: p?.recordings ?? 0, updatedAt: p?.updatedAt ?? null });
}

/** Forget the user's voice. It's learned again from the next recordings. */
export async function DELETE(request: Request) {
  if (!isAuthorized(request)) return unauthorized();
  deleteVoiceProfile();
  return Response.json({ ok: true });
}
