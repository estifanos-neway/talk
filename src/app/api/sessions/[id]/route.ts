import { requestUserId, unauthorized } from "@/lib/auth";
import { getSession } from "@/lib/db";
import { analysisStatus } from "@/lib/jobs/enqueue";

/**
 * Status of one session: { status: "processing" | "needs_speaker" | "done" | "failed", error }, and while processing,
 * its stage, voice shape and wait: { state: "queued" | "running" | "retrying", ahead, startsInSec, doneInSec }.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/sessions/[id]">) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const { id } = await ctx.params;
  const session = await getSession(userId, id);
  if (!session) return Response.json({ error: "Not found" }, { status: 404 });
  const progress = session.status === "processing" ? await analysisStatus(userId, id).catch(() => null) : null;
  return Response.json({ status: session.status, error: session.error, stage: progress?.stage ?? null, peaks: progress?.peaks ?? null, wait: progress?.wait ?? null });
}
