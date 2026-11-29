import type { NextRequest } from "next/server";
import { requestUserId, unauthorized } from "@/lib/auth";
import { chargeSpeech, checkCanAnalyse, isLimitError, limitResponse, meterFrom } from "@/lib/limits";
import { cutToSpeech, slicePcm } from "@/lib/limits/clip";
import { guardRate } from "@/lib/limits/rate";
import { markMomentPractised, saveDrill } from "@/lib/db";
import { assessScripted } from "@/lib/speech/azure";
import { decodeAudio } from "@/lib/speech/decode";
import { withUsage } from "@/lib/usage";
import { recordingConsentRequired } from "@/lib/consent";

/**
 * Read-aloud practice: scores one sentence the user read out.
 * Multipart form: audio (any format, max 30 s), text (the sentence), optional sessionId + lessonIndex.
 * Returns the scores and a per-word breakdown straight away.
 */
export async function POST(request: NextRequest) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const noConsent = await recordingConsentRequired(request, userId);
  if (noConsent) return noConsent;
  const limited = await guardRate(request, "drill", userId);
  if (limited) return limited;
  const meter = meterFrom(request.headers);
  let leftSec: number;
  try {
    ({ leftSec } = await checkCanAnalyse(userId, meter));
  } catch (err) {
    if (isLimitError(err)) return limitResponse(err);
    throw err;
  }
  const form = await request.formData();
  const audio = form.get("audio");
  const text = String(form.get("text") ?? "").trim();
  if (!(audio instanceof File) || !text) return Response.json({ error: "Send 'audio' and 'text'." }, { status: 400 });
  if (text.length > 300) return Response.json({ error: "Practice sentences can be at most 300 characters." }, { status: 400 });

  let decoded;
  try {
    decoded = await decodeAudio(Buffer.from(await audio.arrayBuffer()));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
  if (decoded.durationSec > 30) return Response.json({ error: "Keep practice recordings under 30 seconds." }, { status: 400 });

  // Only speech counts towards the learner's minutes; with fewer left than this take, its start is scored.
  const fitted = cutToSpeech(decoded.pcm, leftSec);
  const pcm = fitted.endMs === null ? decoded.pcm : slicePcm(decoded.pcm, fitted.endMs);

  try {
    const result = await withUsage({ userId, activity: "practice" }, () => assessScripted(pcm, text));
    if (!result.words.length || !result.recognizedText) {
      return Response.json({ error: "We couldn't hear you. Check your microphone and try again." }, { status: 422 });
    }
    const sessionId = String(form.get("sessionId") ?? "") || null;
    const lessonIndexRaw = form.get("lessonIndex");
    const lessonIndex = lessonIndexRaw === null || lessonIndexRaw === "" ? null : Number(lessonIndexRaw);
    const id = await saveDrill(userId, { sessionId, lessonIndex, text, score: result.scores.pronunciation, result });
    await chargeSpeech(userId, { kind: "drill", ref: id, seconds: fitted.speechSec, meter });
    // Saying a moment again counts as practising it (its recording loses its "not practised" dot).
    const momentIndex = Number(form.get("momentIndex") ?? NaN);
    if (sessionId && Number.isInteger(momentIndex)) await markMomentPractised(userId, sessionId, momentIndex);
    return Response.json({ id, ...result });
  } catch (err) {
    console.error("Drill scoring failed:", err);
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
