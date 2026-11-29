import fs from "node:fs";
import { isAuthorized, unauthorized } from "@/lib/auth";
import { getSession } from "@/lib/db";
import { wordClipFile } from "@/lib/clips";
import { currentUserId } from "@/lib/current-user";

/** The user's own voice saying one word where a sound came out differently (MP3), for the accent check. */
export async function GET(request: Request, ctx: RouteContext<"/api/sessions/[id]/word-clips/[n]">) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  const { id, n } = await ctx.params;
  if (!(await getSession(userId, id))) return Response.json({ error: "No clip for this word." }, { status: 404 });
  const file = wordClipFile(id, Number(n));
  if (!/^\d+$/.test(n) || !fs.existsSync(file)) return Response.json({ error: "No clip for this word." }, { status: 404 });
  return new Response(fs.readFileSync(file), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400" } });
}
