import { isAuthorized, unauthorized } from "@/lib/auth";
import { audioResponse, clipKey, isValidId } from "@/lib/storage";
import { getSession } from "@/lib/db";
import { currentUserId } from "@/lib/current-user";

/** The user's own voice for one moment of a recording (MP3), through a short-lived link to the audio store. */
export async function GET(request: Request, ctx: RouteContext<"/api/sessions/[id]/clips/[n]">) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  const { id, n } = await ctx.params;
  if (!isValidId(id) || !/^\d{1,4}$/.test(n) || !(await getSession(userId, id))) return Response.json({ error: "No clip for this moment." }, { status: 404 });
  return audioResponse(clipKey(userId, id, Number(n)), "audio/mpeg", "No clip for this moment.");
}
