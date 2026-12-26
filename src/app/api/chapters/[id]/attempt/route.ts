import { requestUserId, unauthorized } from "@/lib/auth";
import { chargeSpeech, checkCanAnalyse, isLimitError, limitResponse, meterFrom, unscoredNow } from "@/lib/limits";
import { cutToSpeech, slicePcm } from "@/lib/limits/clip";
import { guardRate } from "@/lib/limits/rate";
import { insertChapterAttempt } from "@/lib/db";
import { chapterStep } from "@/lib/curriculum/service";
import { NotHeard, scoreAttempt } from "@/lib/curriculum/scoring";
import { decodeAudio } from "@/lib/speech/decode";
import { recordingConsentRequired } from "@/lib/consent";
import { noteIfOutage } from "@/lib/limits/alerts";
import { PAUSED } from "@/lib/jobs/errors";

/**
 * Scores one spoken attempt in a chapter step. Multipart form: audio (any format, at most 75 s) and step (its index).
 * What to score against comes from the stored chapter, never from the browser. Every try is stored with its id; the
 * one the user moves on with is kept (see the steps route), so a step's result can only come from a real score.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/chapters/[id]/attempt">) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const noConsent = await recordingConsentRequired(request, userId);
  if (noConsent) return noConsent;
  const limited = await guardRate(request, "attempt", userId);
  if (limited) return limited;
  const meter = meterFrom(request.headers);
  let leftSec: number;
  try {
    ({ leftSec } = await checkCanAnalyse(userId, meter));
  } catch (err) {
    if (isLimitError(err)) {
      // With an account the lesson player goes on without a score and keeps this take in the browser. "Getting to know
      // you" uses this route too and shows the limit as before, so the answer carries both.
      const unscored = await unscoredNow(userId);
      return unscored ? Response.json({ error: err.message, limit: { code: err.code, action: err.action }, unscored }, { status: err.status }) : limitResponse(err);
    }
    throw err;
  }
  const { id } = await ctx.params;
  const form = await request.formData();
  const audio = form.get("audio");
  const index = Number(form.get("step"));
  if (!(audio instanceof File) || !Number.isInteger(index)) return Response.json({ error: "Send 'audio' and 'step'." }, { status: 400 });

  const found = await chapterStep(userId, id, index);
  if (!found || found.step.ui.type !== "speak") return Response.json({ error: "That step isn't spoken." }, { status: 404 });

  let decoded;
  try {
    decoded = await decodeAudio(Buffer.from(await audio.arrayBuffer()));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
  if (decoded.durationSec < 1) return Response.json({ error: "That was very short. Try again." }, { status: 422 });
  if (decoded.durationSec > 75) return Response.json({ error: "Keep it under a minute." }, { status: 400 });

  // Only speech counts towards the learner's minutes; with fewer left than this take, its start is scored.
  const fitted = cutToSpeech(decoded.pcm, leftSec);
  const pcm = fitted.endMs === null ? decoded.pcm : slicePcm(decoded.pcm, fitted.endMs);
  const seconds = fitted.endMs === null ? decoded.durationSec : fitted.endMs / 1000;

  try {
    const { result, speech } = await scoreAttempt(userId, found.step, found.skill, found.rule, pcm, seconds);
    const stored = { ...result, words: undefined };
    const attemptId = await insertChapterAttempt(userId, {
      chapterId: id,
      stepIndex: index,
      skill: found.skill,
      ok: result.ok,
      seconds,
      opportunities: result.evidence?.opportunities ?? null,
      errors: result.evidence?.errors ?? null,
      score: result.evidence?.score ?? null,
      result: stored,
      speech,
    });
    await chargeSpeech(userId, { kind: "attempt", ref: attemptId, seconds: fitted.speechSec, meter });
    return Response.json({ ...result, attemptId });
  } catch (err) {
    if (err instanceof NotHeard) return Response.json({ error: "We couldn't hear you. Check your microphone and try again." }, { status: 422 });
    console.error("Chapter attempt scoring failed:", err);
    // The AI or speech account refuses everything (no credit, a dead key): say so plainly, tell the owner. Nothing
    // was charged (chargeSpeech runs only after scoring worked).
    if (await noteIfOutage(err)) return Response.json({ error: PAUSED.attempt, paused: true }, { status: 503 });
    return Response.json({ error: "Scoring didn't work this time. Try again." }, { status: 502 });
  }
}
