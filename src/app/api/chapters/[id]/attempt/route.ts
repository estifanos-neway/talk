import { isAuthorized, unauthorized } from "@/lib/auth";
import { chapterStep, saveChapterStep } from "@/lib/curriculum/service";
import { NotHeard, scoreAttempt } from "@/lib/curriculum/scoring";
import { decodeAudio } from "@/lib/speech/decode";

/**
 * Scores one spoken attempt in a chapter step. Multipart form: audio (any format, at most 75 s) and step (its index).
 * What to score against comes from the stored chapter, never from the browser. A passed checkpoint is saved here, so
 * only a real pass can finish a chapter.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/chapters/[id]/attempt">) {
  if (!isAuthorized(request)) return unauthorized();
  const { id } = await ctx.params;
  const form = await request.formData();
  const audio = form.get("audio");
  const index = Number(form.get("step"));
  if (!(audio instanceof File) || !Number.isInteger(index)) return Response.json({ error: "Send 'audio' and 'step'." }, { status: 400 });

  const found = await chapterStep(id, index);
  if (!found || found.step.ui.type !== "speak") return Response.json({ error: "That step isn't spoken." }, { status: 404 });

  let decoded;
  try {
    decoded = await decodeAudio(Buffer.from(await audio.arrayBuffer()));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
  if (decoded.durationSec < 1) return Response.json({ error: "That was very short. Try again." }, { status: 422 });
  if (decoded.durationSec > 75) return Response.json({ error: "Keep it under a minute." }, { status: 400 });

  try {
    const result = await scoreAttempt(found.step, found.skill, found.rule, decoded.pcm, decoded.durationSec);
    if (found.step.checkpoint && result.ok) saveChapterStep(id, index, { checkpointPassed: true, pills: result.pills });
    return Response.json(result);
  } catch (err) {
    if (err instanceof NotHeard) return Response.json({ error: "We couldn't hear you. Check your microphone and try again." }, { status: 422 });
    console.error("Chapter attempt scoring failed:", err);
    return Response.json({ error: "Scoring didn't work this time. Try again." }, { status: 502 });
  }
}
