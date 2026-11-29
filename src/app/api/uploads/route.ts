import type { NextRequest } from "next/server";
import { enqueueUpload } from "@/lib/jobs/enqueue";
import { QUEUE_DOWN } from "@/lib/jobs/errors";
import { requestUserId, unauthorized } from "@/lib/auth";
import { checkCanAnalyse, isLimitError, limitResponse, meterFrom } from "@/lib/limits";
import { guardRate } from "@/lib/limits/rate";
import { createSession, failSession } from "@/lib/db";
import { decodeAudio } from "@/lib/speech/decode";
import type { SessionSource } from "@/lib/types";
import { recordingConsentRequired } from "@/lib/consent";

const MAX_BYTES = 300 * 1024 * 1024;
const MAX_DURATION_SEC = 2 * 60 * 60;

/**
 * Upload an existing recording (audio or video) where everyone is on one track, e.g. a meeting recording.
 * Multipart form: file, optional topic, optional source ("meeting" by default).
 * The recording is split by speaker; if there are several voices, the session waits for the user to pick theirs.
 */
export async function POST(request: NextRequest) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const noConsent = await recordingConsentRequired(request, userId);
  if (noConsent) return noConsent;
  const limited = await guardRate(request, "upload", userId);
  if (limited) return limited;
  const meter = meterFrom(request.headers);
  try {
    await checkCanAnalyse(userId, meter);
  } catch (err) {
    if (isLimitError(err)) return limitResponse(err);
    throw err;
  }
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a recording to upload." }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "Recordings can be at most 300 MB." }, { status: 400 });

  const topicRaw = form.get("topic");
  const topic = typeof topicRaw === "string" && topicRaw.trim() ? topicRaw.trim().slice(0, 500) : file.name.replace(/\.[^.]+$/, "").slice(0, 120);
  const source: SessionSource = form.get("source") === "practice" ? "practice" : form.get("source") === "dictation" ? "dictation" : "meeting";

  let audio;
  try {
    audio = await decodeAudio(Buffer.from(await file.arrayBuffer()));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
  if (audio.durationSec > MAX_DURATION_SEC) return Response.json({ error: "Recordings can be at most 2 hours." }, { status: 400 });
  if (audio.durationSec < 20) return Response.json({ error: "This recording is too short. Upload at least 20 seconds of speech." }, { status: 400 });

  const id = await createSession(userId, { source, topic, durationSec: audio.durationSec });
  try {
    await enqueueUpload(userId, id, { pcm: audio.pcm, durationSec: audio.durationSec, topic, source, meter });
  } catch (err) {
    console.error(`Couldn't queue upload ${id}:`, err);
    await failSession(userId, id, QUEUE_DOWN).catch(() => {});
    return Response.json({ error: QUEUE_DOWN }, { status: 503 });
  }
  return Response.json({ id }, { status: 202 });
}
