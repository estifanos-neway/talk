import { checkSpeakerChoice } from "@/lib/analysis/upload";
import { isAuthorized, unauthorized } from "@/lib/auth";
import { currentUserId } from "@/lib/current-user";
import { latestSessionJob } from "@/lib/db";
import { enqueueSpeakerChoice } from "@/lib/jobs/enqueue";
import { QUEUE_DOWN } from "@/lib/jobs/errors";

/** The user says which voice in an uploaded recording is theirs: JSON { speaker }. The worker analyses it in turn. */
export async function POST(request: Request, ctx: RouteContext<"/api/sessions/[id]/speaker">) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as { speaker?: string } | null;
  const ok = body?.speaker ? await checkSpeakerChoice(userId, id, body.speaker) : null;
  if (!ok || !body?.speaker) return Response.json({ error: "This recording isn't waiting for a speaker choice, or that speaker doesn't exist." }, { status: 400 });
  try {
    const peaks = (await latestSessionJob(userId, id))?.peaks ?? null;
    await enqueueSpeakerChoice(userId, id, { speaker: body.speaker, durationSec: ok.durationSec, peaks });
  } catch (err) {
    console.error(`Couldn't queue the voice choice for ${id}:`, err);
    return Response.json({ error: QUEUE_DOWN }, { status: 503 });
  }
  return Response.json({ ok: true }, { status: 202 });
}
