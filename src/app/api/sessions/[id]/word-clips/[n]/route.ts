import fs from "node:fs";
import { isAuthorized, unauthorized } from "@/lib/auth";
import { wordClipFile } from "@/lib/clips";

/** The user's own voice saying one word where a sound came out differently (MP3), for the accent check. */
export async function GET(request: Request, ctx: RouteContext<"/api/sessions/[id]/word-clips/[n]">) {
  if (!isAuthorized(request)) return unauthorized();
  const { id, n } = await ctx.params;
  const file = wordClipFile(id, Number(n));
  if (!/^\d+$/.test(n) || !fs.existsSync(file)) return Response.json({ error: "No clip for this word." }, { status: 404 });
  return new Response(fs.readFileSync(file), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400" } });
}
