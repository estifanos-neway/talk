import { isAuthorized, unauthorized } from "@/lib/auth";
import { getProgress } from "@/lib/analysis/progress";
import { getSession } from "@/lib/db";
import { currentUserId } from "@/lib/current-user";

/** Status of one session: { status: "processing" | "done" | "failed", error }, and while processing, its stage and voice shape. */
export async function GET(request: Request, ctx: RouteContext<"/api/sessions/[id]">) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  const { id } = await ctx.params;
  const session = await getSession(userId, id);
  if (!session) return Response.json({ error: "Not found" }, { status: 404 });
  const progress = session.status === "processing" ? getProgress(id) : null;
  return Response.json({ status: session.status, error: session.error, stage: progress?.stage ?? null, peaks: progress?.peaks ?? null });
}
