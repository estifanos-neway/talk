import { isAuthorized, unauthorized } from "@/lib/auth";
import { audioResponse, isValidId, wordClipKey } from "@/lib/storage";
import { getSession } from "@/lib/db";
import { currentUserId } from "@/lib/current-user";

/** The user's own voice saying one word where a sound came out differently (MP3), for the accent check. */
export async function GET(request: Request, ctx: RouteContext<"/api/sessions/[id]/word-clips/[n]">) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  const { id, n } = await ctx.params;
  if (!isValidId(id) || !/^\d{1,4}$/.test(n) || !(await getSession(userId, id))) return Response.json({ error: "No clip for this word." }, { status: 404 });
  return audioResponse(wordClipKey(userId, id, Number(n)), "audio/mpeg", "No clip for this word.");
}
