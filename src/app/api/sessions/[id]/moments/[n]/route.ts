import { isAuthorized, unauthorized } from "@/lib/auth";
import { markMomentPractised } from "@/lib/db";
import { currentUserId } from "@/lib/current-user";

/** Marks one moment as practised (the user went through it to the end), so the path moves on to the next one. */
export async function POST(request: Request, ctx: RouteContext<"/api/sessions/[id]/moments/[n]">) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  const { id, n } = await ctx.params;
  if (!/^\d+$/.test(n)) return Response.json({ error: "Bad moment." }, { status: 400 });
  await markMomentPractised(userId, id, Number(n));
  return Response.json({ ok: true });
}
