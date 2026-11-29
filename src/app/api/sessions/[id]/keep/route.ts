import { requestUserId, unauthorized } from "@/lib/auth";
import { setSessionKeep } from "@/lib/db";

/** POST {keep: boolean}: marks a recording Keep, so the clean-up job leaves its clips and transcript alone. */
export async function POST(request: Request, ctx: RouteContext<"/api/sessions/[id]/keep">) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as { keep?: unknown } | null;
  if (typeof body?.keep !== "boolean") return Response.json({ error: "Send {keep: true} or {keep: false}." }, { status: 400 });
  if (!(await setSessionKeep(userId, id, body.keep))) return Response.json({ error: "No such recording." }, { status: 404 });
  return Response.json({ keep: body.keep });
}
