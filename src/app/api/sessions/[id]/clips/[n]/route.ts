import { requestUserId, unauthorized } from "@/lib/auth";
import { audioResponse, clipKey, isValidId } from "@/lib/storage";
import { getSession } from "@/lib/db";

/** The user's own voice for one moment of a recording (MP3), through a short-lived link to the audio store. */
export async function GET(request: Request, ctx: RouteContext<"/api/sessions/[id]/clips/[n]">) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const { id, n } = await ctx.params;
  if (!isValidId(id) || !/^\d{1,4}$/.test(n) || !(await getSession(userId, id))) return Response.json({ error: "No clip for this moment." }, { status: 404 });
  return audioResponse(request, clipKey(userId, id, Number(n)), "audio/mpeg", "No clip for this moment.");
}
