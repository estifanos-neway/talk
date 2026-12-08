import { requestUserId, unauthorized } from "@/lib/auth";
import { deleteSession, getSession } from "@/lib/db";
import { analysisStatus, removeSessionJobs } from "@/lib/jobs/enqueue";
import { deletePendingAudio } from "@/lib/pending-audio";
import { sessionClipsPrefix, store } from "@/lib/storage";

/**
 * Status of one session: { status: "processing" | "needs_speaker" | "done" | "failed", error }, and while processing,
 * its stage, voice shape and wait: { state: "queued" | "running" | "retrying" | "paused", ahead, startsInSec, doneInSec }.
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

/**
 * Deletes one recording: its row and everything from it, its clips, and its upload if one is still waiting. A
 * recording still waiting to be checked (a call in its hour's hold) is taken off the queue with its audio, so it is
 * never checked or charged.
 */
export async function DELETE(request: Request, ctx: RouteContext<"/api/sessions/[id]">) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const { id } = await ctx.params;
  if (!(await getSession(userId, id))) return Response.json({ error: "Not found" }, { status: 404 });
  await removeSessionJobs(userId, id);
  await store().deletePrefix(sessionClipsPrefix(userId, id));
  await deletePendingAudio(userId, id);
  await deleteSession(userId, id);
  return Response.json({ deleted: true });
}
