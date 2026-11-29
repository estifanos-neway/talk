import { checkSpeakerChoice } from "@/lib/analysis/upload";
import { requestUserId, unauthorized } from "@/lib/auth";
import { checkCanAnalyse, isLimitError, limitResponse, meterFrom } from "@/lib/limits";
import { guardRate } from "@/lib/limits/rate";
import { latestSessionJob } from "@/lib/db";
import { enqueueSpeakerChoice } from "@/lib/jobs/enqueue";
import { QUEUE_DOWN } from "@/lib/jobs/errors";

/** The user says which voice in an uploaded recording is theirs: JSON { speaker }. The worker analyses it in turn. */
export async function POST(request: Request, ctx: RouteContext<"/api/sessions/[id]/speaker">) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const limited = await guardRate(request, "speaker", userId);
  if (limited) return limited;
  const meter = meterFrom(request.headers);
  try {
    await checkCanAnalyse(userId, meter);
  } catch (err) {
    if (isLimitError(err)) return limitResponse(err);
    throw err;
  }
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as { speaker?: string } | null;
  const ok = body?.speaker ? await checkSpeakerChoice(userId, id, body.speaker) : null;
  if (!ok || !body?.speaker) return Response.json({ error: "This recording isn't waiting for a speaker choice, or that speaker doesn't exist." }, { status: 400 });
  try {
    const peaks = (await latestSessionJob(userId, id))?.peaks ?? null;
    await enqueueSpeakerChoice(userId, id, { speaker: body.speaker, durationSec: ok.durationSec, peaks, meter });
  } catch (err) {
    console.error(`Couldn't queue the voice choice for ${id}:`, err);
    return Response.json({ error: QUEUE_DOWN }, { status: 503 });
  }
  return Response.json({ ok: true }, { status: 202 });
}
