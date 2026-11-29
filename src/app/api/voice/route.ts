import { isAuthorized, unauthorized } from "@/lib/auth";
import { deleteVoiceProfile, getVoiceProfile } from "@/lib/db";
import { currentUserId } from "@/lib/current-user";

/** Whether Talk has learned the user's voice yet. */
export async function GET(request: Request) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  const p = await getVoiceProfile(userId);
  return Response.json({ learned: Boolean(p), recordings: p?.recordings ?? 0, updatedAt: p?.updatedAt ?? null });
}

/** Forget the user's voice. It's learned again from the next recordings. */
export async function DELETE(request: Request) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  await deleteVoiceProfile(userId);
  return Response.json({ ok: true });
}
