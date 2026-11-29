import fs from "node:fs";
import { isAuthorized, unauthorized } from "@/lib/auth";
import { getSession } from "@/lib/db";
import { clipFile } from "@/lib/clips";
import { currentUserId } from "@/lib/current-user";

/** The user's own voice for one moment of a recording (MP3). */
export async function GET(request: Request, ctx: RouteContext<"/api/sessions/[id]/clips/[n]">) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  const { id, n } = await ctx.params;
  if (!(await getSession(userId, id))) return Response.json({ error: "No clip for this moment." }, { status: 404 });
  const file = clipFile(id, Number(n));
  if (!/^\d+$/.test(n) || !fs.existsSync(file)) return Response.json({ error: "No clip for this moment." }, { status: 404 });
  return new Response(fs.readFileSync(file), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400" } });
}
