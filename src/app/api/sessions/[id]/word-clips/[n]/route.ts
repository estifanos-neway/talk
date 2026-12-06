import { requestUserId, unauthorized } from "@/lib/auth";
import { audioResponse, isValidId, wordClipKey } from "@/lib/storage";
import { getSession } from "@/lib/db";

/** The user's own voice saying one word where a sound came out differently (MP3), for the accent check. */
export async function GET(request: Request, ctx: RouteContext<"/api/sessions/[id]/word-clips/[n]">) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const { id, n } = await ctx.params;
  if (!isValidId(id) || !/^\d{1,4}$/.test(n) || !(await getSession(userId, id))) return Response.json({ error: "No clip for this word." }, { status: 404 });
  return audioResponse(request, wordClipKey(userId, id, Number(n)), "audio/mpeg", "No clip for this word.");
}
