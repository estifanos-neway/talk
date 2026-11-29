import { isAuthorized, unauthorized } from "@/lib/auth";
import { getSession } from "@/lib/db";
import { analysisStatus } from "@/lib/jobs/enqueue";
import { currentUserId } from "@/lib/current-user";

/**
 * Status of one session: { status: "processing" | "needs_speaker" | "done" | "failed", error }, and while processing,
 * its stage, voice shape and wait: { state: "queued" | "running" | "retrying", ahead, startsInSec, doneInSec }.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/sessions/[id]">) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  const { id } = await ctx.params;
  const session = await getSession(userId, id);
  if (!session) return Response.json({ error: "Not found" }, { status: 404 });
  const progress = session.status === "processing" ? await analysisStatus(userId, id).catch(() => null) : null;
  return Response.json({ status: session.status, error: session.error, stage: progress?.stage ?? null, peaks: progress?.peaks ?? null, wait: progress?.wait ?? null });
}
